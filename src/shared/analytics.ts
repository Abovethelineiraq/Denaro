import { DENARO_MENU_DISHES } from './menu.ts';
import type {
  CreateEvaluationInput,
  DashboardFilters,
  DashboardMetrics,
  DishAnalyticsSummary,
  DishId,
  DishRatingEntry,
  EvaluationSubmission,
  ExternalReviewItem,
  RestaurantAspects,
} from './types.ts';

export const DEFAULT_FILTERS: DashboardFilters = {
  search: '',
  dishId: 'all',
  course: 'all',
  minRating: 1,
  maxRating: 5,
  onlyWithSuggestions: false,
  tableFilter: 'all',
  sortBy: 'newest',
};

const VALID_DISH_IDS = new Set<string>(DENARO_MENU_DISHES.map((d) => d.id));

export function isValidRating(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 5;
}

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  normalized?: CreateEvaluationInput;
}

export function validateEvaluationPayload(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Invalid evaluation payload.' };
  }

  const input = raw as Record<string, unknown>;
  const language = input.language === 'ar' ? 'ar' : 'en';

  if (!isValidRating(input.overallRating)) {
    return {
      valid: false,
      error: 'Overall restaurant rating must be an integer between 1 and 5.',
    };
  }

  const rawAspects = (input.aspects ?? {}) as Record<string, unknown>;
  const aspects: RestaurantAspects = {
    taste: isValidRating(rawAspects.taste) ? rawAspects.taste : input.overallRating,
    service: isValidRating(rawAspects.service) ? rawAspects.service : input.overallRating,
    ambiance: isValidRating(rawAspects.ambiance) ? rawAspects.ambiance : input.overallRating,
    presentation: isValidRating(rawAspects.presentation)
      ? rawAspects.presentation
      : input.overallRating,
  };

  const rawDishes = (input.dishRatings ?? {}) as Record<string, unknown>;
  const dishRatings: Partial<Record<DishId, DishRatingEntry>> = {};
  let ratedDishCount = 0;

  for (const [key, entry] of Object.entries(rawDishes)) {
    if (!VALID_DISH_IDS.has(key) || !entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (!isValidRating(item.rating)) continue;
    ratedDishCount += 1;
    const note = sanitizeText(item.note, 280);
    dishRatings[key as DishId] = note ? { rating: item.rating, note } : { rating: item.rating };
  }

  if (ratedDishCount === 0) {
    return {
      valid: false,
      error: 'Please rate at least one dish from the Event Night tasting menu.',
    };
  }

  const guestName = sanitizeText(input.guestName, 80) || 'Event Guest';
  const tableNumber = sanitizeText(input.tableNumber, 24) || 'VIP';
  const eventNight = sanitizeText(input.eventNight, 80) || 'Denaro Event Night';
  const suggestion = sanitizeText(input.suggestion, 1000);
  const wouldRecommend =
    typeof input.wouldRecommend === 'boolean' ? input.wouldRecommend : input.overallRating >= 4;

  return {
    valid: true,
    normalized: {
      guestName,
      tableNumber,
      language,
      eventNight,
      dishRatings,
      overallRating: input.overallRating,
      aspects,
      suggestion,
      wouldRecommend,
    },
  };
}

export function getEffectiveRatingForFilter(
  evaluation: EvaluationSubmission,
  filters: DashboardFilters,
): number | null {
  if (filters.dishId !== 'all') {
    const entry = evaluation.dishRatings[filters.dishId];
    return entry ? entry.rating : null;
  }
  return evaluation.overallRating;
}

export function filterEvaluations(
  evaluations: EvaluationSubmission[],
  filters: DashboardFilters,
): EvaluationSubmission[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = evaluations.filter((ev) => {
    if (filters.onlyWithSuggestions && ev.suggestion.trim().length === 0) {
      return false;
    }

    if (filters.tableFilter !== 'all' && ev.tableNumber !== filters.tableFilter) {
      return false;
    }

    if (filters.course !== 'all') {
      const courseDishIds = DENARO_MENU_DISHES.filter((d) => d.course === filters.course).map(
        (d) => d.id,
      );
      const hasCourseRating = courseDishIds.some((id) => Boolean(ev.dishRatings[id]));
      if (!hasCourseRating) return false;
    }

    const effectiveRating = getEffectiveRatingForFilter(ev, filters);
    if (effectiveRating === null) return false;
    if (effectiveRating < filters.minRating || effectiveRating > filters.maxRating) {
      return false;
    }

    if (query.length > 0) {
      const dishNotesText = Object.values(ev.dishRatings)
        .map((r) => r?.note ?? '')
        .join(' ')
        .toLowerCase();
      const haystack = `${ev.guestName} ${ev.tableNumber} ${ev.suggestion} ${dishNotesText}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  return filtered.slice().sort((a, b) => {
    switch (filters.sortBy) {
      case 'oldest':
        return a.createdAt.localeCompare(b.createdAt);
      case 'highest_overall':
        return b.overallRating - a.overallRating || b.createdAt.localeCompare(a.createdAt);
      case 'lowest_overall':
        return a.overallRating - b.overallRating || b.createdAt.localeCompare(a.createdAt);
      case 'newest':
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  });
}

function emptyDistribution(): Record<1 | 2 | 3 | 4 | 5, number> {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeDashboardMetrics(evaluations: EvaluationSubmission[]): DashboardMetrics {
  const totalResponses = evaluations.length;
  const overallDistribution = emptyDistribution();

  if (totalResponses === 0) {
    return {
      totalResponses: 0,
      averageOverallRating: 0,
      recommendationRate: 0,
      suggestionCount: 0,
      aspectAverages: { taste: 0, service: 0, ambiance: 0, presentation: 0 },
      overallDistribution,
      dishSummaries: DENARO_MENU_DISHES.map((dish) => ({
        dish,
        responseCount: 0,
        averageRating: 0,
        distribution: emptyDistribution(),
        recentNotes: [],
      })),
      topDish: null,
      lowestDish: null,
    };
  }

  let overallSum = 0;
  let recommendCount = 0;
  let suggestionCount = 0;
  let tasteSum = 0;
  let serviceSum = 0;
  let ambianceSum = 0;
  let presentationSum = 0;

  for (const ev of evaluations) {
    overallSum += ev.overallRating;
    const star = Math.min(5, Math.max(1, Math.round(ev.overallRating))) as 1 | 2 | 3 | 4 | 5;
    overallDistribution[star] += 1;
    if (ev.wouldRecommend) recommendCount += 1;
    if (ev.suggestion.trim().length > 0) suggestionCount += 1;
    tasteSum += ev.aspects.taste;
    serviceSum += ev.aspects.service;
    ambianceSum += ev.aspects.ambiance;
    presentationSum += ev.aspects.presentation;
  }

  const dishSummaries: DishAnalyticsSummary[] = DENARO_MENU_DISHES.map((dish) => {
    const dist = emptyDistribution();
    let count = 0;
    let sum = 0;
    const recentNotes: DishAnalyticsSummary['recentNotes'] = [];

    for (const ev of evaluations) {
      const entry = ev.dishRatings[dish.id];
      if (!entry) continue;
      count += 1;
      sum += entry.rating;
      const star = Math.min(5, Math.max(1, Math.round(entry.rating))) as 1 | 2 | 3 | 4 | 5;
      dist[star] += 1;
      if (entry.note && entry.note.trim().length > 0) {
        recentNotes.push({
          evaluationId: ev.id,
          guestName: ev.guestName,
          tableNumber: ev.tableNumber,
          rating: entry.rating,
          note: entry.note.trim(),
          createdAt: ev.createdAt,
        });
      }
    }

    recentNotes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      dish,
      responseCount: count,
      averageRating: count > 0 ? round1(sum / count) : 0,
      distribution: dist,
      recentNotes,
    };
  });

  const ratedDishes = dishSummaries
    .filter((d) => d.responseCount > 0)
    .slice()
    .sort((a, b) => b.averageRating - a.averageRating || b.responseCount - a.responseCount);

  return {
    totalResponses,
    averageOverallRating: round1(overallSum / totalResponses),
    recommendationRate: Math.round((recommendCount / totalResponses) * 100),
    suggestionCount,
    aspectAverages: {
      taste: round1(tasteSum / totalResponses),
      service: round1(serviceSum / totalResponses),
      ambiance: round1(ambianceSum / totalResponses),
      presentation: round1(presentationSum / totalResponses),
    },
    overallDistribution,
    dishSummaries,
    topDish: ratedDishes[0] ?? null,
    lowestDish: ratedDishes.length > 0 ? ratedDishes[ratedDishes.length - 1] : null,
  };
}

const ALLOWED_APPS_SCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

export function validateAppsScriptWebhookUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Webhook URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Webhook URL must use HTTPS.' };
  }

  if (!ALLOWED_APPS_SCRIPT_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      error: 'Webhook URL must be hosted on script.google.com or script.googleusercontent.com.',
    };
  }

  if (!parsed.pathname.includes('/macros/')) {
    return {
      valid: false,
      error: 'URL must be a deployed Google Apps Script Web App (/macros/s/.../exec).',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export interface ExternalReviewFilter {
  platform: string;
  minRating: number;
  search: string;
}

export function filterExternalReviews(
  reviews: ExternalReviewItem[],
  filter: ExternalReviewFilter,
): ExternalReviewItem[] {
  const q = filter.search.trim().toLowerCase();
  const targetPlatform = filter.platform.trim().toLowerCase();

  return reviews.filter((rev) => {
    if (targetPlatform && targetPlatform !== 'all') {
      const p = rev.platform.toLowerCase();
      if (targetPlatform === 'other') {
        if (p.includes('google')) return false;
      } else if (!p.includes(targetPlatform)) {
        return false;
      }
    }

    if (filter.minRating > 1 && rev.rating !== null && rev.rating < filter.minRating) {
      return false;
    }

    if (q.length > 0) {
      const haystack = `${rev.author} ${rev.platform} ${rev.text}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}
