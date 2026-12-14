import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DEFAULT_FILTERS,
  filterEvaluations,
  validateAppsScriptWebhookUrl,
  validateEvaluationPayload,
} from './src/shared/analytics.ts';
import type {
  CourseCategory,
  DashboardFilters,
  DishId,
  EvaluationSubmission,
  SortOrder,
} from './src/shared/types.ts';
import { generateDenaroCsv, generateDenaroWorkbookBuffer } from './server/excel.ts';
import { fetchLiveDenaroExternalReviews } from './server/externalReviews.ts';
import {
  buildDemoEvaluations,
  buildSheetSyncInfo,
  DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
  getActiveWebhookUrl,
  hashPassword,
  mutateDb,
  readDb,
  verifyPlainPasswordConstantTime,
  verifyScryptHash,
} from './server/store.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
// Default owner credential for the initial deployment. Keep only the scrypt hash
// in source; an environment value or a user-changed database password takes precedence.
const DEFAULT_OWNER_PASSWORD_HASH =
  'denaro-default-owner-v1:047316feb8b3817e148915889880452eb105a9f83957fb92b3f080607b6e4254e2abec2d3bc6662a4030cb6ab1120776a8608c7973a7c09ec4a775f39a87544f';

function getEnvOwnerPassword(): string | undefined {
  const raw = process.env.OWNER_DASHBOARD_PASSWORD?.trim();
  if (!raw || raw === 'MY_OWNER_DASHBOARD_PASSWORD') return undefined;
  return raw;
}

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function signOwnerToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'owner',
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyOwnerToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'owner' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifyOwnerToken(token)) {
    res.status(401).json({ error: 'Unauthorized. Please unlock the Owner Dashboard.' });
    return;
  }
  next();
}

async function postToAppsScriptWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const check = validateAppsScriptWebhookUrl(webhookUrl);
  if (!check.valid || !check.normalizedUrl) {
    return { ok: false, error: check.error || 'Invalid Apps Script webhook URL.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(check.normalizedUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const text = await response.text();
    if (!response.ok) {
      return { ok: false, error: `Google Sheets responded with HTTP ${response.status}` };
    }
    try {
      const json = JSON.parse(text) as { ok?: boolean; error?: string; message?: string };
      if (json.ok === false) {
        return { ok: false, error: json.error || 'Apps Script returned an error.' };
      }
      return { ok: true, message: json.message || 'Synced with Google Sheets.' };
    } catch {
      return { ok: true, message: 'Synced with Google Sheets.' };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to reach Google Sheets webhook.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function parseQueryFilters(query: Request['query']): DashboardFilters {
  const sortCandidate = typeof query.sortBy === 'string' ? query.sortBy : 'newest';
  const sortBy: SortOrder =
    sortCandidate === 'oldest' ||
    sortCandidate === 'highest_overall' ||
    sortCandidate === 'lowest_overall'
      ? sortCandidate
      : 'newest';

  const minRating = Math.min(5, Math.max(1, Number(query.minRating || 1) || 1));
  const maxRating = Math.min(5, Math.max(minRating, Number(query.maxRating || 5) || 5));

  return {
    ...DEFAULT_FILTERS,
    search: typeof query.search === 'string' ? query.search : '',
    dishId: typeof query.dishId === 'string' ? (query.dishId as DishId | 'all') : 'all',
    course: typeof query.course === 'string' ? (query.course as CourseCategory | 'all') : 'all',
    minRating,
    maxRating,
    onlyWithSuggestions: query.onlyWithSuggestions === 'true',
    tableFilter: typeof query.tableFilter === 'string' ? query.tableFilter : 'all',
    sortBy,
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'denaro-event-evaluation' });
  });

  app.get('/api/apps-script', async (_req, res) => {
    try {
      const scriptPath = path.resolve(process.cwd(), 'google-apps-script', 'Code.gs');
      const code = await fs.readFile(scriptPath, 'utf8');
      res.json({ code });
    } catch {
      res.status(500).json({ error: 'Unable to load Google Apps Script template.' });
    }
  });

  app.post('/api/evaluations', async (req, res) => {
    const validation = validateEvaluationPayload(req.body);
    if (!validation.valid || !validation.normalized) {
      res.status(400).json({ error: validation.error || 'Invalid evaluation submission.' });
      return;
    }

    const now = new Date().toISOString();
    const submission: EvaluationSubmission = {
      id: `dnr-${crypto.randomBytes(4).toString('hex')}`,
      ...validation.normalized,
      eventNight: validation.normalized.eventNight || 'Denaro Event Night',
      guestName: validation.normalized.guestName || 'Event Guest',
      tableNumber: validation.normalized.tableNumber || '',
      suggestion: validation.normalized.suggestion || '',
      createdAt: now,
      sheetSyncStatus: 'not_configured',
    };

    const dbSnapshot = await mutateDb((db) => {
      db.evaluations.unshift(submission);
      return {
        webhookUrl: getActiveWebhookUrl(db),
      };
    });

    if (dbSnapshot.webhookUrl) {
      const syncResult = await postToAppsScriptWebhook(dbSnapshot.webhookUrl, {
        action: 'append_evaluation',
        evaluation: {
          ...submission,
          tableNumber: submission.tableNumber || '—',
        },
      });

      const syncedAt = new Date().toISOString();
      await mutateDb((db) => {
        const target = db.evaluations.find((e) => e.id === submission.id);
        if (target) {
          target.sheetSyncStatus = syncResult.ok ? 'synced' : 'failed';
          if (syncResult.ok) {
            target.sheetSyncedAt = syncedAt;
            delete target.sheetSyncError;
          } else {
            target.sheetSyncError = syncResult.error;
          }
        }
        db.lastSyncAt = syncedAt;
        db.lastSyncStatus = syncResult.ok ? 'synced' : 'failed';
        db.lastSyncError = syncResult.ok ? null : syncResult.error ?? null;
      });

      submission.sheetSyncStatus = syncResult.ok ? 'synced' : 'failed';
      if (syncResult.ok) submission.sheetSyncedAt = syncedAt;
      else submission.sheetSyncError = syncResult.error;
    }

    res.status(201).json({ evaluation: submission });
  });

  app.get('/api/owner/status', async (req, res) => {
    const db = await readDb();
    const envPassword = getEnvOwnerPassword();
    const configuredViaEnv = Boolean(envPassword);
    const hasPassword = true;
    const authenticated = verifyOwnerToken(extractBearerToken(req));

    res.json({
      hasPassword,
      configuredViaEnv,
      authenticated,
      sheetSync: buildSheetSyncInfo(db),
    });
  });

  app.post('/api/owner/claim', async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    if (getEnvOwnerPassword() || (await readDb()).ownerPasswordHash) {
      res.status(409).json({
        error: 'Owner password is already configured.',
      });
      return;
    }

    const claimed = await mutateDb((db) => {
      if (db.ownerPasswordHash) {
        return false;
      }
      db.ownerPasswordHash = hashPassword(password);
      return true;
    });

    if (!claimed) {
      res.status(409).json({ error: 'Owner password has already been claimed.' });
      return;
    }

    const token = signOwnerToken();
    res.json({ token, authenticated: true });
  });

  app.post('/api/owner/login', async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const envPassword = getEnvOwnerPassword();
    const db = await readDb();

    let valid = false;
    if (envPassword) {
      valid = verifyPlainPasswordConstantTime(password, envPassword);
    } else if (db.ownerPasswordHash) {
      valid = verifyScryptHash(password, db.ownerPasswordHash);
    } else {
      valid = verifyScryptHash(password, DEFAULT_OWNER_PASSWORD_HASH);
    }

    if (!valid) {
      res.status(401).json({ error: 'Incorrect owner password.' });
      return;
    }

    const token = signOwnerToken();
    res.json({ token, authenticated: true });
  });

  app.post('/api/owner/change-password', requireOwnerAuth, async (req, res) => {
    if (getEnvOwnerPassword()) {
      res.status(400).json({
        error: 'Password is managed by OWNER_DASHBOARD_PASSWORD in server environment.',
      });
      return;
    }
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const result = await mutateDb((db) => {
      const currentHash = db.ownerPasswordHash || DEFAULT_OWNER_PASSWORD_HASH;
      if (!verifyScryptHash(currentPassword, currentHash)) {
        return false;
      }
      db.ownerPasswordHash = hashPassword(newPassword);
      return true;
    });

    if (!result) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    res.json({ ok: true });
  });

  app.get('/api/owner/evaluations', requireOwnerAuth, async (_req, res) => {
    const db = await readDb();
    res.json({
      evaluations: db.evaluations,
      sheetSync: buildSheetSyncInfo(db),
    });
  });

  app.delete('/api/owner/evaluations/:id', requireOwnerAuth, async (req, res) => {
    const id = req.params.id;
    const removed = await mutateDb((db) => {
      const before = db.evaluations.length;
      db.evaluations = db.evaluations.filter((e) => e.id !== id);
      return db.evaluations.length < before;
    });

    if (!removed) {
      res.status(404).json({ error: 'Evaluation not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/owner/seed-reset', requireOwnerAuth, async (req, res) => {
    const mode = req.body?.mode === 'restore_demo' ? 'restore_demo' : 'clear_all';
    const evaluations = await mutateDb((db) => {
      db.evaluations = mode === 'restore_demo' ? buildDemoEvaluations() : [];
      return db.evaluations;
    });
    res.json({ ok: true, evaluations });
  });

  app.post('/api/owner/sheets-config', requireOwnerAuth, async (req, res) => {
    if (req.body?.restoreDefault === true) {
      const sheetSync = await mutateDb((db) => {
        db.googleSheetsWebhookUrl = DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL;
        db.lastSyncError = null;
        return buildSheetSyncInfo(db);
      });
      res.json({ ok: true, sheetSync });
      return;
    }

    const webhookUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl.trim() : '';
    if (!webhookUrl) {
      const sheetSync = await mutateDb((db) => {
        db.googleSheetsWebhookUrl = '';
        db.lastSyncStatus = 'idle';
        db.lastSyncError = null;
        return buildSheetSyncInfo(db);
      });
      res.json({ ok: true, sheetSync });
      return;
    }

    const validation = validateAppsScriptWebhookUrl(webhookUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      res.status(400).json({ error: validation.error || 'Invalid Google Apps Script URL.' });
      return;
    }

    const sheetSync = await mutateDb((db) => {
      db.googleSheetsWebhookUrl = validation.normalizedUrl ?? '';
      db.lastSyncError = null;
      return buildSheetSyncInfo(db);
    });

    res.json({ ok: true, sheetSync });
  });

  app.get('/api/owner/external-reviews', requireOwnerAuth, async (_req, res) => {
    const db = await readDb();
    res.json({ externalReviews: db.externalReviews });
  });

  app.post('/api/owner/external-reviews/refresh', requireOwnerAuth, async (_req, res) => {
    try {
      const snapshot = await fetchLiveDenaroExternalReviews();
      await mutateDb((db) => {
        db.externalReviews = snapshot;
      });
      res.json({ externalReviews: snapshot });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to retrieve external reviews right now.';
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/owner/sheets-sync', requireOwnerAuth, async (req, res) => {
    const action = req.body?.action === 'ping' ? 'ping' : 'sync_all';
    const db = await readDb();
    const webhookUrl = getActiveWebhookUrl(db);
    if (!webhookUrl) {
      res.status(400).json({ error: 'Configure a Google Sheets Webhook URL first.' });
      return;
    }

    const payload =
      action === 'ping'
        ? { action: 'ping' }
        : {
            action: 'sync_all',
            evaluations: db.evaluations.map((ev) => ({
              ...ev,
              tableNumber: ev.tableNumber || '—',
            })),
          };

    const result = await postToAppsScriptWebhook(webhookUrl, payload);
    const now = new Date().toISOString();

    const updated = await mutateDb((draft) => {
      draft.lastSyncAt = now;
      draft.lastSyncStatus = result.ok ? 'synced' : 'failed';
      draft.lastSyncError = result.ok ? null : result.error ?? null;
      if (result.ok && action === 'sync_all') {
        for (const ev of draft.evaluations) {
          ev.sheetSyncStatus = 'synced';
          ev.sheetSyncedAt = now;
          delete ev.sheetSyncError;
        }
      }
      return {
        sheetSync: buildSheetSyncInfo(draft),
        evaluations: draft.evaluations,
      };
    });

    if (!result.ok) {
      res.status(502).json({
        error: result.error || 'Google Sheets sync failed.',
        sheetSync: updated.sheetSync,
      });
      return;
    }

    res.json({
      ok: true,
      message: result.message,
      sheetSync: updated.sheetSync,
      evaluations: updated.evaluations,
    });
  });

  app.get('/api/owner/export/xlsx', requireOwnerAuth, async (req, res) => {
    const db = await readDb();
    const filters = parseQueryFilters(req.query);
    const filtered = filterEvaluations(db.evaluations, filters);
    const buffer = await generateDenaroWorkbookBuffer(filtered);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Denaro-Event-Night-Evaluations.xlsx"',
    );
    res.send(buffer);
  });

  app.get('/api/owner/export/csv', requireOwnerAuth, async (req, res) => {
    const db = await readDb();
    const filters = parseQueryFilters(req.query);
    const filtered = filterEvaluations(db.evaluations, filters);
    const csv = generateDenaroCsv(filtered);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Denaro-Event-Night-Evaluations.csv"',
    );
    res.send(csv);
  });

  if (IS_PRODUCTION) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Denaro Event Night server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Denaro server:', err);
  process.exit(1);
});
