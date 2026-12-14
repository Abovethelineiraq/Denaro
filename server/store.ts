import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { validateAppsScriptWebhookUrl } from '../src/shared/analytics.ts';
import type {
  EvaluationSubmission,
  ExternalReviewsSnapshot,
  SheetSyncInfo,
} from '../src/shared/types.ts';

export const DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbw8fknZ76H8WU6exIdsOEn0O2SEc73nlAHPkYlQHZMcZwmh3ufYLgl0jGLXqJ3sTeB88g/exec';

export interface PersistedDatabase {
  ownerPasswordHash: string | null;
  googleSheetsWebhookUrl: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: 'idle' | 'synced' | 'failed';
  lastSyncError: string | null;
  evaluations: EvaluationSubmission[];
  externalReviews: ExternalReviewsSnapshot | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'denaro-db.json');

export function buildDemoEvaluations(): EvaluationSubmission[] {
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
    {
      id: 'denaro-evt-03',
      guestName: 'Karwan Barzani',
      tableNumber: '',
      language: 'ar',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 4 },
        tabbouleh: { rating: 5 },
        potatoes_coriander: { rating: 4 },
        chicken_liver: {
          rating: 3,
          note: 'تحتاج تقليل وقت التحمير قليلاً لتبقى أكثر طراوة',
        },
        lamb_sausages: { rating: 5, note: 'ممتازة جداً' },
        cheese_rolls: { rating: 4 },
        che_kofta: { rating: 4 },
        main_pistachio_rice: { rating: 5 },
      },
      overallRating: 4,
      aspects: { taste: 4, service: 5, ambiance: 5, presentation: 4 },
      suggestion:
        'الأجواء والموسيقى هادئة ومناسبة جداً لليلة الايفنت. يفضل تقديم كبد الدجاج بدرجة استواء أخف.',
      wouldRecommend: true,
      createdAt: '2026-12-14T19:45:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
    {
      id: 'denaro-evt-04',
      guestName: 'Elena Rostova',
      tableNumber: '',
      language: 'en',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 5 },
        tabbouleh: { rating: 5 },
        potatoes_coriander: { rating: 4 },
        chicken_liver: { rating: 4 },
        lamb_sausages: { rating: 4 },
        cheese_rolls: { rating: 5 },
        che_kofta: { rating: 3, note: 'Could use slightly stronger pomegranate drizzle' },
        main_pistachio_rice: {
          rating: 5,
          note: 'Velvety pistachio sauce was the highlight of the night',
        },
      },
      overallRating: 5,
      aspects: { taste: 5, service: 4, ambiance: 5, presentation: 5 },
      suggestion:
        'Adding a small tasting card describing the spice origins on the table would elevate the experience even further.',
      wouldRecommend: true,
      createdAt: '2026-12-14T20:03:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
    {
      id: 'denaro-evt-05',
      guestName: 'Omar Al-Rawi',
      tableNumber: '',
      language: 'ar',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 4 },
        tabbouleh: { rating: 4 },
        potatoes_coriander: { rating: 5 },
        chicken_liver: { rating: 4 },
        lamb_sausages: { rating: 3, note: 'ملحها مرتفع قليلاً' },
        cheese_rolls: { rating: 5 },
        che_kofta: { rating: 5, note: 'أفضل شي كوفتا في أربيل' },
        main_pistachio_rice: { rating: 4 },
      },
      overallRating: 4,
      aspects: { taste: 4, service: 4, ambiance: 4, presentation: 5 },
      suggestion:
        'نقانق اللحم ممتازة بالتوابل لكن يفضل تقليل الملح قليلاً. برك الجبنة والشي كوفتا فوق الممتاز.',
      wouldRecommend: true,
      createdAt: '2026-12-14T20:22:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
    {
      id: 'denaro-evt-06',
      guestName: 'Rami Mansour',
      tableNumber: '',
      language: 'en',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 5 },
        tabbouleh: { rating: 5 },
        potatoes_coriander: { rating: 5 },
        cheese_rolls: { rating: 4 },
        main_pistachio_rice: { rating: 5 },
      },
      overallRating: 5,
      aspects: { taste: 5, service: 5, ambiance: 5, presentation: 4 },
      suggestion: '',
      wouldRecommend: true,
      createdAt: '2026-12-14T20:39:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
    {
      id: 'denaro-evt-07',
      guestName: 'Dina Sabri',
      tableNumber: '',
      language: 'ar',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 4 },
        tabbouleh: { rating: 3, note: 'الليمون قليل بعض الشيء' },
        potatoes_coriander: { rating: 4 },
        chicken_liver: { rating: 3 },
        lamb_sausages: { rating: 4 },
        cheese_rolls: { rating: 4 },
        che_kofta: { rating: 4 },
        main_pistachio_rice: { rating: 4 },
      },
      overallRating: 4,
      aspects: { taste: 4, service: 3, ambiance: 5, presentation: 4 },
      suggestion:
        'تقديم المشروبات الباردة بشكل أسرع عند وصول الضيوف، والتبولة تحتاج زيادة عصير ليمون.',
      wouldRecommend: true,
      createdAt: '2026-12-14T20:54:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
    {
      id: 'denaro-evt-08',
      guestName: 'Tariq Al-Nuaimi',
      tableNumber: '',
      language: 'en',
      eventNight: 'Denaro Event Night',
      dishRatings: {
        fattoush: { rating: 5 },
        tabbouleh: { rating: 5 },
        potatoes_coriander: { rating: 5, note: 'Best batata harra texture' },
        chicken_liver: { rating: 5 },
        lamb_sausages: { rating: 5 },
        cheese_rolls: { rating: 5 },
        che_kofta: { rating: 5 },
        main_pistachio_rice: { rating: 5, note: '10/10 presentation & aroma' },
      },
      overallRating: 5,
      aspects: { taste: 5, service: 5, ambiance: 5, presentation: 5 },
      suggestion: 'Host more seasonal tasting evenings like this at World Trade Centre!',
      wouldRecommend: true,
      createdAt: '2026-12-14T21:10:00.000Z',
      sheetSyncStatus: 'not_configured',
    },
  ];
}

let writeQueue: Promise<void> = Promise.resolve();

async function ensureDbExists(): Promise<PersistedDatabase> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
    return {
      ownerPasswordHash:
        typeof parsed.ownerPasswordHash === 'string' ? parsed.ownerPasswordHash : null,
      googleSheetsWebhookUrl:
        typeof parsed.googleSheetsWebhookUrl === 'string'
          ? parsed.googleSheetsWebhookUrl
          : DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
      lastSyncStatus:
        parsed.lastSyncStatus === 'synced' || parsed.lastSyncStatus === 'failed'
          ? parsed.lastSyncStatus
          : 'idle',
      lastSyncError: typeof parsed.lastSyncError === 'string' ? parsed.lastSyncError : null,
      evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
      externalReviews:
        parsed.externalReviews && typeof parsed.externalReviews === 'object'
          ? parsed.externalReviews
          : null,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      const initial: PersistedDatabase = {
        ownerPasswordHash: null,
        googleSheetsWebhookUrl: DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
        lastSyncAt: null,
        lastSyncStatus: 'idle',
        lastSyncError: null,
        evaluations: buildDemoEvaluations(),
        externalReviews: null,
      };
      await writeDbAtomic(initial);
      return initial;
    }
    throw err;
  }
}

async function writeDbAtomic(db: PersistedDatabase): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = path.resolve(DATA_DIR, `denaro-db.${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpFile, DB_FILE);
}

export async function readDb(): Promise<PersistedDatabase> {
  await writeQueue;
  return ensureDbExists();
}

export function mutateDb<T>(fn: (db: PersistedDatabase) => T | Promise<T>): Promise<T> {
  const task = writeQueue.then(async () => {
    const db = await ensureDbExists();
    const result = await fn(db);
    await writeDbAtomic(db);
    return result;
  });
  writeQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  const keyBuffer = Buffer.from(hexKey, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function verifyPlainPasswordConstantTime(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function maskWebhookUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const tail = segments[segments.length - 1] ?? 'exec';
    const tokenSeg = segments.length >= 3 ? segments[segments.length - 2] : '';
    const maskedToken =
      tokenSeg.length > 10 ? `${tokenSeg.slice(0, 6)}...${tokenSeg.slice(-4)}` : '***';
    return `${parsed.origin}/macros/s/${maskedToken}/${tail}`;
  } catch {
    return '***';
  }
}

export function getActiveWebhookUrl(db: PersistedDatabase): string | null {
  const envUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  if (envUrl && !envUrl.startsWith('MY_') && validateAppsScriptWebhookUrl(envUrl).valid) {
    return envUrl;
  }
  if (db.googleSheetsWebhookUrl === '') return null;
  return db.googleSheetsWebhookUrl ?? DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL;
}

export function buildSheetSyncInfo(db: PersistedDatabase): SheetSyncInfo {
  const activeUrl = getActiveWebhookUrl(db);
  return {
    configured: Boolean(activeUrl),
    isDefaultUrl: activeUrl === DEFAULT_GOOGLE_SHEETS_WEBHOOK_URL,
    maskedUrl: maskWebhookUrl(activeUrl),
    lastSyncAt: db.lastSyncAt,
    lastSyncStatus: db.lastSyncStatus,
    lastSyncError: db.lastSyncError,
    totalSyncedRows: db.evaluations.filter((e) => e.sheetSyncStatus === 'synced').length,
  };
}
