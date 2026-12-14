import React, { useMemo, useState } from 'react';
import { Download, Search, Star, Trash2 } from 'lucide-react';
import {
  computeDashboardMetrics,
  DEFAULT_FILTERS,
  filterEvaluations,
} from '../shared/analytics';
import { COURSE_LABELS, DENARO_MENU_DISHES } from '../shared/menu';
import type {
  CourseCategory,
  DashboardFilters,
  DishId,
  EvaluationSubmission,
  ExternalReviewsSnapshot,
  Language,
  SheetSyncInfo,
  SortOrder,
} from '../shared/types';
import { getCopy } from '../i18n/translations';
import type { OwnerTab } from './TopBar';
import { SheetSyncPanel } from './SheetSyncPanel';
import { ExternalReviewsPanel } from './ExternalReviewsPanel';

interface OwnerDashboardViewProps {
  language: Language;
  token: string;
  evaluations: EvaluationSubmission[];
  externalReviews: ExternalReviewsSnapshot | null;
  sheetSync: SheetSyncInfo;
  configuredViaEnv: boolean;
  activeTab: OwnerTab;
  onSelectTab: (tab: OwnerTab) => void;
  onEvaluationsChange: (next: EvaluationSubmission[]) => void;
  onExternalReviewsChange: (next: ExternalReviewsSnapshot) => void;
  onSyncChange: (info: SheetSyncInfo, evaluations?: EvaluationSubmission[]) => void;
  onToggleLanguage: () => void;
}

export const OwnerDashboardView: React.FC<OwnerDashboardViewProps> = ({
  language,
  token,
  evaluations,
  externalReviews,
  sheetSync,
  configuredViaEnv,
  activeTab,
  onSelectTab,
  onEvaluationsChange,
  onExternalReviewsChange,
  onSyncChange,
  onToggleLanguage,
}) => {
  const copy = getCopy(language);
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [ratingPreset, setRatingPreset] = useState<'all' | '5' | '4plus' | '3below'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const uniqueTables = useMemo(() => {
    const set = new Set(evaluations.map((e) => e.tableNumber).filter(Boolean));
    return Array.from(set).sort();
  }, [evaluations]);

  const filteredEvaluations = useMemo(
    () => filterEvaluations(evaluations, filters),
    [evaluations, filters],
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(filteredEvaluations),
    [filteredEvaluations],
  );

  const applyRatingPreset = (preset: 'all' | '5' | '4plus' | '3below') => {
    setRatingPreset(preset);
    if (preset === 'all') {
      setFilters((p) => ({ ...p, minRating: 1, maxRating: 5 }));
    } else if (preset === '5') {
      setFilters((p) => ({ ...p, minRating: 5, maxRating: 5 }));
    } else if (preset === '4plus') {
      setFilters((p) => ({ ...p, minRating: 4, maxRating: 5 }));
    } else {
      setFilters((p) => ({ ...p, minRating: 1, maxRating: 3 }));
    }
  };

  const resetAllFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setRatingPreset('all');
  };

  const buildFilterQueryString = () => {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.dishId !== 'all') params.set('dishId', filters.dishId);
    if (filters.course !== 'all') params.set('course', filters.course);
    params.set('minRating', String(filters.minRating));
    params.set('maxRating', String(filters.maxRating));
    if (filters.onlyWithSuggestions) params.set('onlyWithSuggestions', 'true');
    if (filters.tableFilter !== 'all') params.set('tableFilter', filters.tableFilter);
    params.set('sortBy', filters.sortBy);
    return params.toString();
  };

  const handleDownloadExport = async (format: 'xlsx' | 'csv') => {
    setExportError(null);
    try {
      const qs = buildFilterQueryString();
      const res = await fetch(`/api/owner/export/${format}?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setExportError('Unable to generate export file.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Denaro-Event-Night-Evaluations.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Network error downloading export file.');
    }
  };

  const handleDeleteEvaluation = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/owner/evaluations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onEvaluationsChange(evaluations.filter((e) => e.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetData = async (mode: 'clear_all' | 'restore_demo') => {
    const res = await fetch('/api/owner/seed-reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode }),
    });
    const data = (await res.json()) as { evaluations?: EvaluationSubmission[] };
    if (res.ok && data.evaluations) {
      onEvaluationsChange(data.evaluations);
    }
  };

  const suggestionRows = useMemo(
    () => filteredEvaluations.filter((e) => e.suggestion.trim().length > 0),
    [filteredEvaluations],
  );

  const dishNotesList = useMemo(() => {
    const items: Array<{
      id: string;
      dishName: string;
      guestName: string;
      tableNumber: string;
      rating: number;
      note: string;
      createdAt: string;
    }> = [];
    for (const ev of filteredEvaluations) {
      for (const dish of DENARO_MENU_DISHES) {
        const entry = ev.dishRatings[dish.id];
        if (entry?.note && entry.note.trim().length > 0) {
          items.push({
            id: `${ev.id}-${dish.id}`,
            dishName: language === 'ar' ? dish.nameAr : dish.nameEn,
            guestName: ev.guestName,
            tableNumber: ev.tableNumber,
            rating: entry.rating,
            note: entry.note,
            createdAt: ev.createdAt,
          });
        }
      }
    }
    return items;
  }, [filteredEvaluations, language]);

  const showEvaluationFilters = activeTab !== 'sheets' && activeTab !== 'external';

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
      {/* Executive Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E6E0D6] pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-[#8C6B3A]">{copy.heroKicker}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#141210] sm:text-4xl">
            {copy.owner.title}
          </h1>
          <p className="mt-1 text-sm text-[#574C3F]">{copy.owner.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="min-h-[40px] rounded-lg border border-[#D4CBC0] bg-white px-4 py-2 text-xs font-medium text-[#141210] hover:border-[#141210] whitespace-nowrap"
          >
            {copy.switchLang}
          </button>
          <button
            type="button"
            onClick={() => handleDownloadExport('xlsx')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#141210] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2C2722] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{copy.owner.exportXlsx}</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadExport('csv')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4CBC0] bg-white px-4 py-2 text-xs font-medium text-[#141210] hover:border-[#141210] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{copy.owner.exportCsv}</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div className="mt-4 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          {exportError}
        </div>
      )}

      {/* Mobile Sub-Navigation Tabs */}
      <div className="mt-5 flex flex-wrap gap-1 rounded-xl border border-[#E6E0D6] bg-white p-1 md:hidden">
        {(
          [
            { key: 'overview', label: copy.owner.tabOverview },
            { key: 'suggestions', label: copy.owner.tabSuggestions },
            { key: 'evaluations', label: copy.owner.tabEvaluations },
            { key: 'external', label: copy.owner.tabExternal },
            { key: 'sheets', label: copy.owner.tabSheets },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => onSelectTab(tab.key)}
            className={`min-h-[38px] flex-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              activeTab === tab.key
                ? 'bg-[#141210] text-[#FAF9F6]'
                : 'text-[#574C3F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* KPI Strip */}
      <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5">
          <p className="text-xs text-[#786B5D]">{copy.owner.kpiResponses}</p>
          <p className="mt-2 font-mono-tabular text-3xl font-semibold text-[#141210]">
            {metrics.totalResponses}
          </p>
          <p className="mt-1 text-xs text-[#574C3F] tabular-nums">
            {metrics.recommendationRate}% {language === 'ar' ? 'يوصون بالمطعم' : 'recommend'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5">
          <p className="text-xs text-[#786B5D]">{copy.owner.kpiOverall}</p>
          <p dir="ltr" className="mt-2 font-mono-tabular text-3xl font-semibold text-[#8C6B3A]">
            {metrics.totalResponses > 0 ? metrics.averageOverallRating.toFixed(1) : '—'}
            <span className="text-base text-[#786B5D]"> / 5</span>
          </p>
          <p className="mt-1 text-xs text-[#574C3F] tabular-nums">
            {language === 'ar' ? 'المذاق' : 'Taste'}{' '}
            <span dir="ltr" className="inline-block font-mono-tabular">
              {metrics.aspectAverages.taste.toFixed(1)}
            </span>{' '}
            · {language === 'ar' ? 'الخدمة' : 'Service'}{' '}
            <span dir="ltr" className="inline-block font-mono-tabular">
              {metrics.aspectAverages.service.toFixed(1)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5">
          <p className="text-xs text-[#786B5D]">{copy.owner.kpiTopDish}</p>
          <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-[#141210]">
            {metrics.topDish
              ? language === 'ar'
                ? metrics.topDish.dish.nameAr
                : metrics.topDish.dish.nameEn
              : '—'}
          </p>
          <p dir="ltr" className="mt-1 font-mono-tabular text-xs text-[#16A34A]">
            {metrics.topDish ? `${metrics.topDish.averageRating.toFixed(1)} / 5.0` : 'No data'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5">
          <p className="text-xs text-[#786B5D]">{copy.owner.kpiAttention}</p>
          <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-[#141210]">
            {metrics.lowestDish
              ? language === 'ar'
                ? metrics.lowestDish.dish.nameAr
                : metrics.lowestDish.dish.nameEn
              : '—'}
          </p>
          <p dir="ltr" className="mt-1 font-mono-tabular text-xs text-[#D97706]">
            {metrics.lowestDish
              ? `${metrics.lowestDish.averageRating.toFixed(1)} / 5.0 (${metrics.lowestDish.responseCount})`
              : 'No data'}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#E6E0D6] bg-white p-5 lg:col-span-1">
          <p className="text-xs text-[#786B5D]">{copy.owner.kpiSuggestions}</p>
          <p className="mt-2 font-mono-tabular text-3xl font-semibold text-[#141210]">
            {metrics.suggestionCount}
          </p>
          <p className="mt-1 text-xs text-[#574C3F] tabular-nums">
            {sheetSync.configured
              ? `${sheetSync.totalSyncedRows} ${language === 'ar' ? 'متزامن مع الشيت' : 'synced to Sheet'}`
              : language === 'ar'
                ? 'Google Sheet غير مربوط'
                : 'Sheet sync ready to link'}
          </p>
        </div>
      </section>

      {/* Filter Toolbar */}
      {showEvaluationFilters && (
        <section className="mt-6 rounded-2xl border border-[#E6E0D6] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#141210]">{copy.owner.filtersTitle}</h2>
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-medium text-[#8C6B3A] hover:underline"
            >
              {copy.owner.resetFilters}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-3.5 start-3.5 h-4 w-4 text-[#786B5D]" />
              <input
                type="search"
                aria-label={copy.owner.searchPlaceholder}
                placeholder={copy.owner.searchPlaceholder}
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                className="h-11 w-full rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] pe-3 ps-10 text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by dish"
              value={filters.dishId}
              onChange={(e) =>
                setFilters((p) => ({ ...p, dishId: e.target.value as DishId | 'all' }))
              }
              className="h-11 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            >
              <option value="all">{copy.owner.allDishes}</option>
              {DENARO_MENU_DISHES.map((dish) => (
                <option key={dish.id} value={dish.id}>
                  {language === 'ar' ? dish.nameAr : dish.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by course"
              value={filters.course}
              onChange={(e) =>
                setFilters((p) => ({ ...p, course: e.target.value as CourseCategory | 'all' }))
              }
              className="h-11 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            >
              <option value="all">{copy.courseAll}</option>
              <option value="cold_meze">{COURSE_LABELS.cold_meze[language]}</option>
              <option value="hot_meze">{COURSE_LABELS.hot_meze[language]}</option>
              <option value="main_course">{COURSE_LABELS.main_course[language]}</option>
            </select>

            <select
              aria-label="Filter by rating range"
              value={ratingPreset}
              onChange={(e) =>
                applyRatingPreset(e.target.value as 'all' | '5' | '4plus' | '3below')
              }
              className="h-11 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            >
              <option value="all">{copy.owner.ratingAll}</option>
              <option value="5">{copy.owner.rating5}</option>
              <option value="4plus">{copy.owner.rating4Plus}</option>
              <option value="3below">{copy.owner.rating3Below}</option>
            </select>

            <select
              aria-label="Sort evaluations"
              value={filters.sortBy}
              onChange={(e) =>
                setFilters((p) => ({ ...p, sortBy: e.target.value as SortOrder }))
              }
              className="h-11 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            >
              <option value="newest">{copy.owner.sortNewest}</option>
              <option value="oldest">{copy.owner.sortOldest}</option>
              <option value="highest_overall">{copy.owner.sortHighest}</option>
              <option value="lowest_overall">{copy.owner.sortLowest}</option>
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by table"
              value={filters.tableFilter}
              onChange={(e) => setFilters((p) => ({ ...p, tableFilter: e.target.value }))}
              className="h-10 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:outline-none"
            >
              <option value="all">{copy.owner.allTables}</option>
              {uniqueTables.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={filters.onlyWithSuggestions}
              onClick={() =>
                setFilters((p) => ({ ...p, onlyWithSuggestions: !p.onlyWithSuggestions }))
              }
              className={`min-h-[40px] rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                filters.onlyWithSuggestions
                  ? 'border-[#141210] bg-[#141210] text-[#FAF9F6]'
                  : 'border-[#D4CBC0] bg-[#FAF9F6] text-[#574C3F] hover:text-[#141210]'
              }`}
            >
              {copy.owner.onlySuggestions}
            </button>

            <span className="text-xs text-[#786B5D] tabular-nums">
              {filteredEvaluations.length} / {evaluations.length}{' '}
              {language === 'ar' ? 'تقييم معروض' : 'shown'}
            </span>
          </div>
        </section>
      )}

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'external' && (
          <ExternalReviewsPanel
            language={language}
            token={token}
            snapshot={externalReviews}
            onSnapshotUpdated={onExternalReviewsChange}
          />
        )}

        {activeTab === 'sheets' && (
          <SheetSyncPanel
            language={language}
            token={token}
            sheetSync={sheetSync}
            configuredViaEnv={configuredViaEnv}
            onSyncUpdated={onSyncChange}
            onDownloadExcel={() => handleDownloadExport('xlsx')}
            onDownloadCsv={() => handleDownloadExport('csv')}
            onResetData={handleResetData}
          />
        )}

        {showEvaluationFilters && filteredEvaluations.length === 0 && (
          <section className="rounded-2xl border border-[#E6E0D6] bg-white p-12 text-center">
            <p className="font-display text-2xl font-semibold text-[#141210]">
              {copy.owner.noResults}
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 min-h-[42px] rounded-lg bg-[#141210] px-5 py-2 text-xs font-medium text-[#FAF9F6]"
            >
              {copy.owner.clearFilterCta}
            </button>
          </section>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && filteredEvaluations.length > 0 && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Dish Performance Matrix */}
            <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6 lg:col-span-8">
              <div className="border-b border-[#E6E0D6] pb-4">
                <h2 className="font-display text-2xl font-semibold text-[#141210]">
                  {language === 'ar'
                    ? 'ترتيب وأداء الأطباق الثمانية'
                    : '8-Dish Tasting Performance Matrix'}
                </h2>
                <p className="mt-1 text-xs text-[#574C3F]">
                  {language === 'ar'
                    ? 'متوسط التقييم وتوزيع النجوم لكل طبق في قائمة الايفنت'
                    : 'Average score, response volume, and star distribution per dish'}
                </p>
              </div>

              <div className="mt-4 divide-y divide-[#F0ECE4]">
                {metrics.dishSummaries
                  .slice()
                  .sort((a, b) => b.averageRating - a.averageRating)
                  .map((item, idx) => {
                    const widthPct = Math.round((item.averageRating / 5) * 100);
                    const isLow = item.responseCount > 0 && item.averageRating < 3.6;
                    return (
                      <div key={item.dish.id} className="py-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <span className="font-mono-tabular text-xs text-[#786B5D]">
                              0{idx + 1}.{' '}
                            </span>
                            <span className="text-sm font-semibold text-[#141210]">
                              {language === 'ar' ? item.dish.nameAr : item.dish.nameEn}
                            </span>
                            <span className="mx-2 text-xs text-[#9C9286]">·</span>
                            <span className="text-xs text-[#786B5D]">
                              {language === 'ar' ? item.dish.nameEn : item.dish.nameAr}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 font-mono-tabular text-xs">
                            <span className="text-[#786B5D]">
                              {item.responseCount}{' '}
                              {language === 'ar' ? 'تقييم' : 'votes'}
                            </span>
                            <span
                              dir="ltr"
                              className={`inline-block font-semibold ${
                                isLow ? 'text-[#D97706]' : 'text-[#141210]'
                              }`}
                            >
                              {item.averageRating.toFixed(1)} / 5.0
                            </span>
                          </div>
                        </div>

                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F3EFE6]">
                          <div
                            className={`h-full rounded-full ${
                              isLow ? 'bg-[#D97706]' : 'bg-[#B08D57]'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>

                        {item.recentNotes[0] && (
                          <p dir="auto" className="mt-2 text-xs text-[#574C3F]">
                            “{item.recentNotes[0].note}” — {item.recentNotes[0].guestName} (
                            {item.recentNotes[0].tableNumber})
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            </section>

            {/* Aspects & Overall Star Distribution */}
            <aside className="space-y-6 lg:col-span-4">
              <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
                <h3 className="font-display text-xl font-semibold text-[#141210]">
                  {language === 'ar' ? 'تفصيل التقييم العام' : 'Hospitality Pillars'}
                </h3>
                <div className="mt-4 space-y-4">
                  {(
                    [
                      { label: copy.aspectTaste, val: metrics.aspectAverages.taste },
                      { label: copy.aspectService, val: metrics.aspectAverages.service },
                      { label: copy.aspectAmbiance, val: metrics.aspectAverages.ambiance },
                      {
                        label: copy.aspectPresentation,
                        val: metrics.aspectAverages.presentation,
                      },
                    ] as const
                  ).map((row) => (
                    <div key={row.label}>
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#141210]">{row.label}</span>
                        <span
                          dir="ltr"
                          className="inline-block font-mono-tabular font-semibold text-[#8C6B3A]"
                        >
                          {row.val.toFixed(1)} / 5.0
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F3EFE6]">
                        <div
                          className="h-full rounded-full bg-[#141210]"
                          style={{ width: `${Math.round((row.val / 5) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
                <h3 className="font-display text-xl font-semibold text-[#141210]">
                  {language === 'ar'
                    ? 'توزيع التقييم العام'
                    : 'Overall Star Distribution'}
                </h3>
                <div className="mt-4 space-y-2.5">
                  {([5, 4, 3, 2, 1] as const).map((star) => {
                    const count = metrics.overallDistribution[star];
                    const pct =
                      metrics.totalResponses > 0
                        ? Math.round((count / metrics.totalResponses) * 100)
                        : 0;
                    return (
                      <div key={star} className="flex items-center gap-3 text-xs">
                        <span className="w-8 font-mono-tabular font-medium text-[#141210]">
                          {star}★
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F3EFE6]">
                          <div
                            className="h-full rounded-full bg-[#B08D57]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-14 text-end font-mono-tabular text-[#574C3F]">
                          {count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </aside>
          </div>
        )}

        {/* SUGGESTIONS & NOTES TAB */}
        {activeTab === 'suggestions' && filteredEvaluations.length > 0 && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
              <h2 className="font-display text-2xl font-semibold text-[#141210]">
                {language === 'ar' ? 'اقتراحات الضيوف العامة' : 'Guest Suggestions'}
              </h2>
              <p className="mt-1 text-xs text-[#574C3F]">
                {suggestionRows.length}{' '}
                {language === 'ar' ? 'اقتراح مكتوب' : 'written suggestions'}
              </p>

              <div className="mt-4 divide-y divide-[#F0ECE4]">
                {suggestionRows.length === 0 ? (
                  <p className="py-8 text-sm text-[#786B5D]">
                    {language === 'ar'
                      ? 'لا توجد اقتراحات مكتوبة ضمن هذه الفلاتر.'
                      : 'No general suggestions in the filtered set.'}
                  </p>
                ) : (
                  suggestionRows.map((ev) => (
                    <article key={ev.id} className="py-4">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#786B5D]">
                        <span>
                          <strong className="text-[#141210]">{ev.guestName}</strong> ·{' '}
                          {ev.tableNumber}
                        </span>
                        <span dir="ltr" className="font-mono-tabular text-[#8C6B3A]">
                          {ev.overallRating}.0 ★
                        </span>
                      </div>
                      <p dir="auto" className="mt-2 text-sm leading-relaxed text-[#141210]">
                        {ev.suggestion}
                      </p>
                    </article>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
              <h2 className="font-display text-2xl font-semibold text-[#141210]">
                {language === 'ar' ? 'ملاحظات الأطباق للشيف' : 'Dish-Level Chef Notes'}
              </h2>
              <p className="mt-1 text-xs text-[#574C3F]">
                {dishNotesList.length}{' '}
                {language === 'ar' ? 'ملاحظة خاصة على الأطباق' : 'dish tasting notes'}
              </p>

              <div className="mt-4 divide-y divide-[#F0ECE4]">
                {dishNotesList.length === 0 ? (
                  <p className="py-8 text-sm text-[#786B5D]">
                    {language === 'ar'
                      ? 'لا توجد ملاحظات أطباق ضمن هذه الفلاتر.'
                      : 'No dish notes in the filtered set.'}
                  </p>
                ) : (
                  dishNotesList.map((item) => (
                    <article key={item.id} className="py-4">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#8C6B3A]">{item.dishName}</span>
                        <span dir="ltr" className="font-mono-tabular text-[#574C3F]">
                          {item.rating}.0 ★ · {item.tableNumber}
                        </span>
                      </div>
                      <p dir="auto" className="mt-1.5 text-sm text-[#141210]">
                        {item.note}
                      </p>
                      <p className="mt-1 text-xs text-[#786B5D]">{item.guestName}</p>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* EVALUATIONS TABLE TAB */}
        {activeTab === 'evaluations' && filteredEvaluations.length > 0 && (
          <section className="overflow-hidden rounded-2xl border border-[#E6E0D6] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-xs">
                <thead>
                  <tr className="border-b border-[#E6E0D6] bg-[#FAF9F6] text-[#574C3F]">
                    <th className="px-3 py-3.5 text-start font-semibold whitespace-nowrap">
                      {language === 'ar' ? 'الضيف' : 'Guest'}
                    </th>
                    <th className="px-2 py-3.5 text-start font-semibold whitespace-nowrap">
                      {language === 'ar' ? 'الطاولة' : 'Table'}
                    </th>
                    <th className="px-2 py-3.5 text-end font-semibold whitespace-nowrap">
                      {language === 'ar' ? 'العام' : 'Overall'}
                    </th>
                    {DENARO_MENU_DISHES.map((d) => {
                      const shortEn: Record<DishId, string> = {
                        fattoush: 'Fattoush',
                        tabbouleh: 'Tabbouleh',
                        potatoes_coriander: 'Potatoes',
                        chicken_liver: 'Liver',
                        lamb_sausages: 'Sausages',
                        cheese_rolls: 'Cheese',
                        che_kofta: 'Che Kofta',
                        main_pistachio_rice: 'Main',
                      };
                      const shortAr: Record<DishId, string> = {
                        fattoush: 'فتوش',
                        tabbouleh: 'تبولة',
                        potatoes_coriander: 'بطاطا',
                        chicken_liver: 'كبد',
                        lamb_sausages: 'نقانق',
                        cheese_rolls: 'برك',
                        che_kofta: 'كوفتا',
                        main_pistachio_rice: 'الرئيسي',
                      };
                      return (
                        <th
                          key={d.id}
                          className="px-2 py-3.5 text-end font-semibold whitespace-nowrap"
                          title={`${d.nameEn} — ${d.nameAr}`}
                        >
                          {language === 'ar' ? shortAr[d.id] : shortEn[d.id]}
                        </th>
                      );
                    })}
                    <th className="px-3 py-3.5 text-start font-semibold whitespace-nowrap">
                      {language === 'ar' ? 'الاقتراح' : 'Suggestion'}
                    </th>
                    <th className="px-2 py-3.5 text-start font-semibold whitespace-nowrap">
                      {language === 'ar' ? 'الشيت' : 'Sheet'}
                    </th>
                    <th className="px-2 py-3.5 text-end font-semibold whitespace-nowrap">
                      {language === 'ar' ? 'حذف' : 'Del'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {filteredEvaluations.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#FAF9F6]/70">
                      <td className="max-w-[140px] truncate px-3 py-3 font-medium text-[#141210] whitespace-nowrap">
                        {ev.guestName}
                      </td>
                      <td className="px-2 py-3 font-mono-tabular text-[#574C3F] whitespace-nowrap">
                        {ev.tableNumber}
                      </td>
                      <td className="px-2 py-3 text-end font-mono-tabular font-semibold text-[#8C6B3A] whitespace-nowrap">
                        <span dir="ltr" className="inline-flex items-center gap-1">
                          <Star className="h-3 w-3 fill-[#B08D57] text-[#B08D57]" />
                          {ev.overallRating}.0
                        </span>
                      </td>
                      {DENARO_MENU_DISHES.map((d) => {
                        const r = ev.dishRatings[d.id]?.rating;
                        return (
                          <td
                            key={d.id}
                            className={`px-2 py-3 text-end font-mono-tabular ${
                              r && r <= 3
                                ? 'font-semibold text-[#D97706]'
                                : 'text-[#141210]'
                            }`}
                          >
                            {r ?? '—'}
                          </td>
                        );
                      })}
                      <td
                        dir="auto"
                        className="max-w-[180px] truncate px-3 py-3 text-[#574C3F]"
                        title={ev.suggestion || ''}
                      >
                        {ev.suggestion || '—'}
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap text-[#574C3F]">
                        {ev.sheetSyncStatus === 'synced'
                          ? language === 'ar'
                            ? 'متزامن'
                            : 'Synced'
                          : ev.sheetSyncStatus === 'failed'
                            ? language === 'ar'
                              ? 'فشل'
                              : 'Failed'
                            : language === 'ar'
                              ? 'محلي'
                              : 'Local'}
                      </td>
                      <td className="px-2 py-3 text-end">
                        <button
                          type="button"
                          disabled={deletingId === ev.id}
                          aria-label={`Delete evaluation by ${ev.guestName}`}
                          onClick={() => handleDeleteEvaluation(ev.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#786B5D] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};
