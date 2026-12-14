import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardMetrics,
  DEFAULT_FILTERS,
  filterEvaluations,
  filterExternalReviews,
  validateAppsScriptWebhookUrl,
  validateEvaluationPayload,
} from './analytics.ts';
import type { EvaluationSubmission, ExternalReviewItem } from './types.ts';

const SAMPLE_EVALUATIONS: EvaluationSubmission[] = [
  {
    id: 'eval-1',
    guestName: 'Zaid Al-Barzani',
    tableNumber: 'T-04',
    language: 'ar',
    eventNight: 'Denaro Event Night',
    dishRatings: {
      fattoush: { rating: 5, note: 'Fresh sumac crunch' },
      main_pistachio_rice: { rating: 5, note: 'Pistachio sauce was unforgettable' },
      che_kofta: { rating: 4 },
    },
    overallRating: 5,
    aspects: { taste: 5, service: 5, ambiance: 5, presentation: 5 },
    suggestion: 'Keep the pistachio sauce chicken on the permanent menu.',
    wouldRecommend: true,
    createdAt: '2026-12-14T19:30:00.000Z',
    sheetSyncStatus: 'synced',
  },
  {
    id: 'eval-2',
    guestName: 'Lina Haddad',
    tableNumber: 'T-09',
    language: 'en',
    eventNight: 'Denaro Event Night',
    dishRatings: {
      fattoush: { rating: 4 },
      chicken_liver: { rating: 2, note: 'Slightly overcooked' },
      cheese_rolls: { rating: 5 },
      main_pistachio_rice: { rating: 5 },
    },
    overallRating: 3,
    aspects: { taste: 3, service: 4, ambiance: 5, presentation: 4 },
    suggestion: '',
    wouldRecommend: false,
    createdAt: '2026-12-14T20:15:00.000Z',
    sheetSyncStatus: 'not_configured',
  },
];

test('validateEvaluationPayload accepts valid payload and clamps/normalizes fields', () => {
  const result = validateEvaluationPayload({
    guestName: '  Sara  ',
    tableNumber: 'VIP-2',
    language: 'ar',
    overallRating: 5,
    aspects: { taste: 5, service: 4, ambiance: 5, presentation: 5 },
    dishRatings: {
      fattoush: { rating: 5, note: 'Crisp!' },
      unknown_dish: { rating: 5 },
    },
    suggestion: 'Lovely evening!',
    wouldRecommend: true,
  });

  assert.equal(result.valid, true);
  assert.equal(result.normalized?.guestName, 'Sara');
  assert.equal(result.normalized?.dishRatings.fattoush?.rating, 5);
  assert.equal((result.normalized?.dishRatings as Record<string, unknown>)['unknown_dish'], undefined);

  const anonymous = validateEvaluationPayload({
    language: 'ar',
    overallRating: 4,
    dishRatings: { fattoush: { rating: 4 } },
  });
  assert.equal(anonymous.valid, true);
  assert.equal(anonymous.normalized?.guestName, 'Event Guest');
  assert.equal(anonymous.normalized?.tableNumber, '');
});

test('validateEvaluationPayload rejects missing dish ratings or invalid overall rating', () => {
  const missingDishes = validateEvaluationPayload({
    overallRating: 5,
    dishRatings: {},
  });
  assert.equal(missingDishes.valid, false);

  const badOverall = validateEvaluationPayload({
    overallRating: 7,
    dishRatings: { fattoush: { rating: 5 } },
  });
  assert.equal(badOverall.valid, false);
});

test('filterEvaluations filters by suggestion, dish rating, and search text', () => {
  const withSuggestions = filterEvaluations(SAMPLE_EVALUATIONS, {
    ...DEFAULT_FILTERS,
    onlyWithSuggestions: true,
  });
  assert.equal(withSuggestions.length, 1);
  assert.equal(withSuggestions[0].id, 'eval-1');

  const lowLiver = filterEvaluations(SAMPLE_EVALUATIONS, {
    ...DEFAULT_FILTERS,
    dishId: 'chicken_liver',
    maxRating: 3,
  });
  assert.equal(lowLiver.length, 1);
  assert.equal(lowLiver[0].id, 'eval-2');

  const bySearch = filterEvaluations(SAMPLE_EVALUATIONS, {
    ...DEFAULT_FILTERS,
    search: 'pistachio',
  });
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].id, 'eval-1');
});

test('computeDashboardMetrics calculates averages, dish rankings, and distributions', () => {
  const metrics = computeDashboardMetrics(SAMPLE_EVALUATIONS);
  assert.equal(metrics.totalResponses, 2);
  assert.equal(metrics.averageOverallRating, 4);
  assert.equal(metrics.recommendationRate, 50);
  assert.equal(metrics.suggestionCount, 1);
  assert.equal(metrics.topDish?.dish.id, 'main_pistachio_rice');
  assert.equal(metrics.lowestDish?.dish.id, 'chicken_liver');
  assert.equal(metrics.lowestDish?.averageRating, 2);
});

test('validateAppsScriptWebhookUrl allows Google Apps Script URLs and blocks SSRF hosts', () => {
  const valid = validateAppsScriptWebhookUrl(
    'https://script.google.com/macros/s/AKfycbx123456789/exec',
  );
  assert.equal(valid.valid, true);

  const loopback = validateAppsScriptWebhookUrl('http://127.0.0.1:8080/macros/s/test/exec');
  assert.equal(loopback.valid, false);

  const metadata = validateAppsScriptWebhookUrl('https://169.254.169.254/latest/meta-data');
  assert.equal(metadata.valid, false);

  const wrongHost = validateAppsScriptWebhookUrl('https://evil.example.com/macros/s/abc/exec');
  assert.equal(wrongHost.valid, false);

  const defaultUrl = validateAppsScriptWebhookUrl(
    'https://script.google.com/macros/s/AKfycbw8fknZ76H8WU6exIdsOEn0O2SEc73nlAHPkYlQHZMcZwmh3ufYLgl0jGLXqJ3sTeB88g/exec',
  );
  assert.equal(defaultUrl.valid, true);
});

test('filterExternalReviews filters by platform, minimum rating, and search text', () => {
  const sampleExternal: ExternalReviewItem[] = [
    {
      id: '1',
      platform: 'Google Maps',
      author: 'Ali Hasan',
      rating: 5,
      publishedAtText: '2 weeks ago',
      text: 'Amazing atmosphere and pistachio chicken dish in Erbil.',
      sentiment: 'positive',
    },
    {
      id: '2',
      platform: 'TripAdvisor',
      author: 'Maya Karam',
      rating: 3,
      publishedAtText: '1 month ago',
      text: 'Good service though weekend evenings get busy.',
      sentiment: 'mixed',
    },
  ];

  const mapsOnly = filterExternalReviews(sampleExternal, {
    platform: 'google',
    minRating: 1,
    search: '',
  });
  assert.equal(mapsOnly.length, 1);
  assert.equal(mapsOnly[0].id, '1');

  const otherOnly = filterExternalReviews(sampleExternal, {
    platform: 'other',
    minRating: 1,
    search: '',
  });
  assert.equal(otherOnly.length, 1);
  assert.equal(otherOnly[0].id, '2');

  const highRated = filterExternalReviews(sampleExternal, {
    platform: 'all',
    minRating: 4,
    search: 'pistachio',
  });
  assert.equal(highRated.length, 1);
  assert.equal(highRated[0].id, '1');
});
