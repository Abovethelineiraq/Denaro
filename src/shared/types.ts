export type Language = 'en' | 'ar';

export type CourseCategory = 'cold_meze' | 'hot_meze' | 'main_course';

export type DishId =
  | 'fattoush'
  | 'tabbouleh'
  | 'potatoes_coriander'
  | 'chicken_liver'
  | 'lamb_sausages'
  | 'cheese_rolls'
  | 'che_kofta'
  | 'main_pistachio_rice';

export interface DishItem {
  id: DishId;
  course: CourseCategory;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
}

export interface DishRatingEntry {
  rating: number;
  note?: string;
}

export interface RestaurantAspects {
  taste: number;
  service: number;
  ambiance: number;
  presentation: number;
}

export type SheetSyncStatus = 'synced' | 'failed' | 'not_configured';

export interface EvaluationSubmission {
  id: string;
  guestName: string;
  tableNumber: string;
  language: Language;
  eventNight: string;
  dishRatings: Partial<Record<DishId, DishRatingEntry>>;
  overallRating: number;
  aspects: RestaurantAspects;
  suggestion: string;
  wouldRecommend: boolean;
  createdAt: string;
  sheetSyncStatus: SheetSyncStatus;
  sheetSyncedAt?: string;
  sheetSyncError?: string;
}

export interface CreateEvaluationInput {
  guestName?: string;
  tableNumber?: string;
  language: Language;
  eventNight?: string;
  dishRatings: Partial<Record<DishId, DishRatingEntry>>;
  overallRating: number;
  aspects: RestaurantAspects;
  suggestion?: string;
  wouldRecommend: boolean;
}

export type SortOrder = 'newest' | 'oldest' | 'highest_overall' | 'lowest_overall';

export interface DashboardFilters {
  search: string;
  dishId: DishId | 'all';
  course: CourseCategory | 'all';
  minRating: number;
  maxRating: number;
  onlyWithSuggestions: boolean;
  tableFilter: string;
  sortBy: SortOrder;
}

export interface DishAnalyticsSummary {
  dish: DishItem;
  responseCount: number;
  averageRating: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  recentNotes: Array<{
    evaluationId: string;
    guestName: string;
    tableNumber: string;
    rating: number;
    note: string;
    createdAt: string;
  }>;
}

export interface DashboardMetrics {
  totalResponses: number;
  averageOverallRating: number;
  recommendationRate: number;
  suggestionCount: number;
  aspectAverages: RestaurantAspects;
  overallDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
  dishSummaries: DishAnalyticsSummary[];
  topDish: DishAnalyticsSummary | null;
  lowestDish: DishAnalyticsSummary | null;
}

export interface SheetSyncInfo {
  configured: boolean;
  isDefaultUrl: boolean;
  maskedUrl: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: 'idle' | 'synced' | 'failed';
  lastSyncError: string | null;
  totalSyncedRows: number;
}

export interface ExternalPlatformRating {
  platform: string;
  rating: number | null;
  maxRating: number;
  reviewCount: number | null;
  url?: string;
  summary?: string;
}

export interface ExternalReviewItem {
  id: string;
  platform: string;
  author: string;
  rating: number | null;
  publishedAtText: string;
  text: string;
  sentiment: 'positive' | 'mixed' | 'negative';
  sourceUrl?: string;
}

export interface ExternalGroundedSource {
  title: string;
  uri: string;
  kind: 'maps' | 'web';
}

export interface ExternalReviewsSnapshot {
  placeName: string;
  address: string;
  summaryEn: string;
  summaryAr: string;
  platformRatings: ExternalPlatformRating[];
  reviews: ExternalReviewItem[];
  sources: ExternalGroundedSource[];
  fetchedAt: string;
}

export interface OwnerStatusResponse {
  hasPassword: boolean;
  configuredViaEnv: boolean;
  authenticated: boolean;
  sheetSync: SheetSyncInfo;
}
