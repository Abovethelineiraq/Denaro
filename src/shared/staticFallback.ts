import { DENARO_MENU_DISHES } from './menu';
import { validateAppsScriptWebhookUrl, validateEvaluationPayload } from './analytics';
import type {
  CreateEvaluationInput,
  EvaluationSubmission,
  OwnerStatusResponse,
  SheetSyncInfo,
} from './types';

export const DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbw8fknZ76H8WU6exIdsOEn0O2SEc73nlAHPkYlQHZMcZwmh3ufYLgl0jGLXqJ3sTeB88g/exec';

const STORAGE_KEY = 'denaro_static_state_v1';
// SHA-256 of `denaro-static:Axp2027@`; changed browser-local passwords override it.
const DEFAULT_OWNER_PASSWORD_HASH =
  '05143d4301c5ccaca34b685f9cc06588dfc439cb804ff9166969cfead2c0087e';

interface StaticState {
  ownerPassHashHex: string | null;
  webhookUrl: string;
  lastSyncAt: string | null;
  lastSyncStatus: 'idle' | 'synced' | 'failed';
  lastSyncError: string | null;
  evaluations: EvaluationSubmission[];
}

function buildInitialStaticEvaluations(): EvaluationSubmission[] {
  return [
    {
      id: 'denaro-evt-01',
      guestName: 'Mustafa Al-Talabani',
      tableNumber: '',
      language: 'ar',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 5, note: 'توازن رائع لدبس الرمان والخبز المقرمش' },
        tabbouleh: { rating: 5 },
        potatoes_coriander: { rating: 5, note: 'مقرمشة جداً ونكهة الكزبرة واضحة' },
        chicken_liver: { rating: 4 },
        lamb_sausages: { rating: 5 },
        cheese_rolls: { rating: 5 },
        che_kofta: { rating: 4 },
        main_pistachio_rice: {
          rating: 5,
          note: 'صلصة الفستق مع الدجاج خرافية وتستحق أن تكون طبقاً دائماً',
        },
      },
      overallRating: 5,
      aspects: { taste: 5, service: 5, ambiance: 5, presentation: 5 },
      suggestion:
        'أتمنى تثبيت الطبق الرئيسي بصلصة الفستق في المنيو الرسمي للمطعم مع زيادة خيارات الحلويات الشامية.',
      wouldRecommend: true,
      createdAt: '2026-12-14T19:12:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
    {
      id: 'denaro-evt-02',
      guestName: 'Nadia Khoury',
      tableNumber: '',
      language: 'en',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 5 },
        tabbouleh: { rating: 4, note: 'Fresh and bright citrus balance' },
        potatoes_coriander: { rating: 5 },
        chicken_liver: { rating: 5, note: 'Perfectly caramelized pomegranate glaze' },
        lamb_sausages: { rating: 4 },
        cheese_rolls: { rating: 5, note: 'Crisp pastry, rich akkawi filling' },
        che_kofta: { rating: 5 },
        main_pistachio_rice: { rating: 5 },
      },
      overallRating: 5,
      aspects: { taste: 5, service: 5, ambiance: 5, presentation: 5 },
      suggestion:
        'Wonderful pacing between the cold meze and main course. Staff were remarkably attentive.',
      wouldRecommend: true,
      createdAt: '2026-12-14T19:28:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
  ];
}

function loadStaticState(): StaticState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StaticState>;
      return {
        ownerPassHashHex:
          typeof parsed.ownerPassHashHex === 'string' ? parsed.ownerPassHashHex : null,
        webhookUrl:
          typeof parsed.webhookUrl === 'string'
            ? parsed.webhookUrl
            : DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
        lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
        lastSyncStatus:
          parsed.lastSyncStatus === 'synced' || parsed.lastSyncStatus === 'failed'
            ? parsed.lastSyncStatus
            : 'idle',
        lastSyncError: typeof parsed.lastSyncError === 'string' ? parsed.lastSyncError : null,
        evaluations: Array.isArray(parsed.evaluations)
          ? parsed.evaluations
          : buildInitialStaticEvaluations(),
      };
    }
  } catch {
    // Fallback to clean state if localStorage is unavailable
  }

  const fresh: StaticState = {
    ownerPassHashHex: null,
    webhookUrl: DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
    lastSyncAt: null,
    lastSyncStatus: 'idle',
    lastSyncError: null,
    evaluations: buildInitialStaticEvaluations(),
  };
  saveStaticState(fresh);
  return fresh;
}

function saveStaticState(state: StaticState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function isNonBackendResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return res.status === 404 || res.status === 405 || !ct.toLowerCase().includes('application/json');
}

function maskUrl(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const segs = parsed.pathname.split('/').filter(Boolean);
    const tail = segs[segs.length - 1] ?? 'exec';
    const token = segs.length >= 3 ? segs[segs.length - 2] : '';
    const masked = token.length > 10 ? `${token.slice(0, 6)}...${token.slice(-4)}` : '***';
    return `${parsed.origin}/macros/s/${masked}/${tail}`;
  } catch {
    return '***';
  }
}

export function getStaticSheetSyncInfo(): SheetSyncInfo {
  const state = loadStaticState();
  return {
    configured: Boolean(state.webhookUrl),
    isDefaultUrl: state.webhookUrl === DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
    maskedUrl: maskUrl(state.webhookUrl),
    lastSyncAt: state.lastSyncAt,
    lastSyncStatus: state.lastSyncStatus,
    lastSyncError: state.lastSyncError,
    totalSyncedRows: state.evaluations.filter((e) => e.sheetSyncStatus === 'synced').length,
  };
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(`denaro-static:${input}`);
  const hashBuf = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getStaticOwnerStatus(token: string | null): OwnerStatusResponse {
  const state = loadStaticState();
  return {
    hasPassword: true,
    configuredViaEnv: false,
    authenticated: Boolean(token && token.startsWith('static-owner-')),
    sheetSync: getStaticSheetSyncInfo(),
  };
}

export async function claimStaticOwnerPassword(
  password: string,
): Promise<{ token?: string; error?: string }> {
  const trimmed = password.trim();
  if (trimmed.length < 6 || trimmed.length > 128) {
    return { error: 'Password must be between 6 and 128 characters.' };
  }
  const state = loadStaticState();
  if (state.ownerPassHashHex) {
    return { error: 'Owner password has already been claimed on this browser.' };
  }
  state.ownerPassHashHex = await sha256Hex(trimmed);
  saveStaticState(state);
  return { token: `static-owner-${Date.now()}` };
}

export async function loginStaticOwnerPassword(
  password: string,
): Promise<{ token?: string; error?: string }> {
  const state = loadStaticState();
  const hash = await sha256Hex(password);
  const expectedHash = state.ownerPassHashHex || DEFAULT_OWNER_PASSWORD_HASH;
  if (hash !== expectedHash) {
    return { error: 'Incorrect owner password.' };
  }
  return { token: `static-owner-${Date.now()}` };
}

export async function changeStaticOwnerPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  const state = loadStaticState();
  const currentHash = await sha256Hex(currentPassword);
  const expectedHash = state.ownerPassHashHex || DEFAULT_OWNER_PASSWORD_HASH;
  if (currentHash !== expectedHash) {
    return { ok: false, error: 'Current password is incorrect.' };
  }
  const trimmed = newPassword.trim();
  if (trimmed.length < 6 || trimmed.length > 128) {
    return { ok: false, error: 'New password must be between 6 and 128 characters.' };
  }
  state.ownerPassHashHex = await sha256Hex(trimmed);
  saveStaticState(state);
  return { ok: true };
}

async function postDirectToAppsScript(
  webhookUrl: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const check = validateAppsScriptWebhookUrl(webhookUrl);
  if (!check.valid || !check.normalizedUrl) return false;
  try {
    await fetch(check.normalizedUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    return true;
  } catch {
    return false;
  }
}

export async function submitStaticEvaluation(
  input: CreateEvaluationInput,
): Promise<{ evaluation?: EvaluationSubmission; error?: string }> {
  const validation = validateEvaluationPayload(input);
  if (!validation.valid || !validation.normalized) {
    return { error: validation.error || 'Invalid evaluation submission.' };
  }

  const now = new Date().toISOString();
  const submission: EvaluationSubmission = {
    id: `dnr-${Math.random().toString(16).slice(2, 10)}`,
    ...validation.normalized,
    eventNight: validation.normalized.eventNight || 'Denaro Event Night',
    guestName: validation.normalized.guestName || 'Event Guest',
    tableNumber: '',
    suggestion: validation.normalized.suggestion || '',
    createdAt: now,
    sheetSyncStatus: 'not_configured',
  };

  const state = loadStaticState();
  state.evaluations.unshift(submission);

  if (state.webhookUrl) {
    const ok = await postDirectToAppsScript(state.webhookUrl, {
      action: 'append_evaluation',
      evaluation: { ...submission, tableNumber: '—' },
    });
    const syncedAt = new Date().toISOString();
    submission.sheetSyncStatus = ok ? 'synced' : 'failed';
    if (ok) submission.sheetSyncedAt = syncedAt;
    state.lastSyncAt = syncedAt;
    state.lastSyncStatus = ok ? 'synced' : 'failed';
    state.lastSyncError = ok ? null : 'Could not reach Google Sheets endpoint.';
  }

  saveStaticState(state);
  return { evaluation: submission };
}

export function getStaticEvaluations(): EvaluationSubmission[] {
  return loadStaticState().evaluations;
}

export function deleteStaticEvaluation(id: string): EvaluationSubmission[] {
  const state = loadStaticState();
  state.evaluations = state.evaluations.filter((e) => e.id !== id);
  saveStaticState(state);
  return state.evaluations;
}

export function resetStaticEvaluations(mode: 'clear_all' | 'restore_demo'): EvaluationSubmission[] {
  const state = loadStaticState();
  state.evaluations = mode === 'restore_demo' ? buildInitialStaticEvaluations() : [];
  saveStaticState(state);
  return state.evaluations;
}

export function saveStaticWebhookUrl(
  webhookUrl: string,
  restoreDefault = false,
): { sheetSync?: SheetSyncInfo; error?: string } {
  const state = loadStaticState();
  if (restoreDefault) {
    state.webhookUrl = DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL;
    state.lastSyncError = null;
    saveStaticState(state);
    return { sheetSync: getStaticSheetSyncInfo() };
  }
  const trimmed = webhookUrl.trim();
  if (!trimmed) {
    state.webhookUrl = '';
    state.lastSyncStatus = 'idle';
    state.lastSyncError = null;
    saveStaticState(state);
    return { sheetSync: getStaticSheetSyncInfo() };
  }
  const check = validateAppsScriptWebhookUrl(trimmed);
  if (!check.valid || !check.normalizedUrl) {
    return { error: check.error || 'Invalid Google Apps Script URL.' };
  }
  state.webhookUrl = check.normalizedUrl;
  state.lastSyncError = null;
  saveStaticState(state);
  return { sheetSync: getStaticSheetSyncInfo() };
}

export async function syncStaticToSheets(action: 'ping' | 'sync_all'): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  sheetSync: SheetSyncInfo;
  evaluations: EvaluationSubmission[];
}> {
  const state = loadStaticState();
  if (!state.webhookUrl) {
    return {
      ok: false,
      error: 'Configure a Google Sheets Webhook URL first.',
      sheetSync: getStaticSheetSyncInfo(),
      evaluations: state.evaluations,
    };
  }

  const payload =
    action === 'ping'
      ? { action: 'ping' }
      : {
          action: 'sync_all',
          evaluations: state.evaluations.map((e) => ({ ...e, tableNumber: e.tableNumber || '—' })),
        };
  const ok = await postDirectToAppsScript(state.webhookUrl, payload);
  const now = new Date().toISOString();
  state.lastSyncAt = now;
  state.lastSyncStatus = ok ? 'synced' : 'failed';
  state.lastSyncError = ok ? null : 'Network error reaching Google Sheets.';
  if (ok && action === 'sync_all') {
    for (const ev of state.evaluations) {
      ev.sheetSyncStatus = 'synced';
      ev.sheetSyncedAt = now;
      delete ev.sheetSyncError;
    }
  }
  saveStaticState(state);
  return {
    ok,
    message: ok ? 'Dispatched sync request to Google Sheets.' : undefined,
    error: ok ? undefined : 'Failed to reach Google Sheets.',
    sheetSync: getStaticSheetSyncInfo(),
    evaluations: state.evaluations,
  };
}

export function generateClientCsv(evaluations: EvaluationSubmission[]): string {
  const esc = (val: unknown): string => {
    const s = val === null || val === undefined ? '' : String(val);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'ID',
    'Submitted At',
    'Guest Name',
    'Language',
    'Overall Rating',
    'Taste',
    'Service',
    'Ambiance',
    'Presentation',
    'Recommend',
    ...DENARO_MENU_DISHES.map((d) => `${d.nameEn} (${d.nameAr})`),
    'Guest Suggestion',
    'Dish Tasting Notes',
    'Sheet Sync Status',
  ];
  const lines = [headers.map(esc).join(',')];
  for (const ev of evaluations) {
    const notes = DENARO_MENU_DISHES.map((d) => {
      const n = ev.dishRatings[d.id]?.note;
      return n ? `${d.nameEn}: ${n}` : '';
    })
      .filter(Boolean)
      .join(' | ');
    const row = [
      ev.id,
      ev.createdAt,
      ev.guestName,
      ev.language.toUpperCase(),
      ev.overallRating,
      ev.aspects.taste,
      ev.aspects.service,
      ev.aspects.ambiance,
      ev.aspects.presentation,
      ev.wouldRecommend ? 'Yes' : 'No',
      ...DENARO_MENU_DISHES.map((d) => ev.dishRatings[d.id]?.rating ?? ''),
      ev.suggestion,
      notes,
      ev.sheetSyncStatus,
    ];
    lines.push(row.map(esc).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
