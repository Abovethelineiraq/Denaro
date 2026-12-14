import React, { useMemo, useState } from 'react';
import { Check, MessageSquare, Star } from 'lucide-react';
import { COURSE_LABELS, DENARO_MENU_DISHES } from '../shared/menu';
import type {
  CourseCategory,
  DishId,
  DishRatingEntry,
  EvaluationSubmission,
  Language,
  RestaurantAspects,
} from '../shared/types';
import { getCopy } from '../i18n/translations';
import { StarRatingInput } from './StarRatingInput';

interface GuestEvaluationViewProps {
  language: Language;
}

const TABLE_PRESETS = ['VIP-01', 'VIP-02', 'T-01', 'T-04', 'T-07', 'T-10'];

export const GuestEvaluationView: React.FC<GuestEvaluationViewProps> = ({ language }) => {
  const copy = getCopy(language);
  const [guestName, setGuestName] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [activeCourse, setActiveCourse] = useState<CourseCategory | 'all'>('all');
  const [dishRatings, setDishRatings] = useState<Partial<Record<DishId, DishRatingEntry>>>({});
  const [openNotes, setOpenNotes] = useState<Partial<Record<DishId, boolean>>>({});

  const [overallRating, setOverallRating] = useState<number>(0);
  const [aspects, setAspects] = useState<RestaurantAspects>({
    taste: 0,
    service: 0,
    ambiance: 0,
    presentation: 0,
  });
  const [wouldRecommend, setWouldRecommend] = useState<boolean>(true);
  const [suggestion, setSuggestion] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedEval, setSubmittedEval] = useState<EvaluationSubmission | null>(null);

  const ratedDishCount = useMemo(
    () => Object.values(dishRatings).filter((entry) => Boolean(entry && entry.rating > 0)).length,
    [dishRatings],
  );

  const visibleDishes = useMemo(() => {
    if (activeCourse === 'all') return DENARO_MENU_DISHES;
    return DENARO_MENU_DISHES.filter((d) => d.course === activeCourse);
  }, [activeCourse]);

  const handleDishStar = (dishId: DishId, rating: number) => {
    setErrorMessage(null);
    setDishRatings((prev) => ({
      ...prev,
      [dishId]: {
        ...prev[dishId],
        rating,
      },
    }));
  };

  const handleDishNote = (dishId: DishId, note: string) => {
    setDishRatings((prev) => ({
      ...prev,
      [dishId]: {
        rating: prev[dishId]?.rating ?? 0,
        note,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (ratedDishCount === 0) {
      setErrorMessage(copy.validationMissingDish);
      document.getElementById('tasting-menu')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (overallRating < 1 || overallRating > 5) {
      setErrorMessage(copy.validationMissingOverall);
      document.getElementById('overall-rating')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          tableNumber,
          language,
          eventNight: 'Denaro Event Night',
          dishRatings,
          overallRating,
          aspects: {
            taste: aspects.taste || overallRating,
            service: aspects.service || overallRating,
            ambiance: aspects.ambiance || overallRating,
            presentation: aspects.presentation || overallRating,
          },
          suggestion,
          wouldRecommend,
        }),
      });

      const data = (await response.json()) as {
        evaluation?: EvaluationSubmission;
        error?: string;
      };

      if (!response.ok || !data.evaluation) {
        setErrorMessage(data.error || 'Could not submit evaluation.');
        return;
      }

      setSubmittedEval(data.evaluation);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setErrorMessage('Network error while submitting evaluation. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSubmittedEval(null);
    setGuestName('');
    setTableNumber('');
    setDishRatings({});
    setOpenNotes({});
    setOverallRating(0);
    setAspects({ taste: 0, service: 0, ambiance: 0, presentation: 0 });
    setWouldRecommend(true);
    setSuggestion('');
    setErrorMessage(null);
  };

  if (submittedEval) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
        <section className="rounded-2xl border border-[#E6E0D6] bg-white p-8 sm:p-12">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-[#141210] text-[#FAF9F6]">
            <Check className="h-6 w-6" />
          </div>
          <p className="text-xs font-medium tracking-wide text-[#8C6B3A]">
            {copy.heroKicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-[#141210] sm:text-4xl [text-wrap:balance]">
            {copy.thankYouTitle}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#574C3F]">
            {copy.thankYouSubtitle}
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 border-y border-[#E6E0D6] py-6 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#786B5D]">{copy.guestNameLabel}</p>
              <p className="mt-1 font-medium text-[#141210]">{submittedEval.guestName}</p>
            </div>
            <div>
              <p className="text-xs text-[#786B5D]">{copy.tableLabel}</p>
              <p className="mt-1 font-mono-tabular text-sm font-medium text-[#141210]">
                {submittedEval.tableNumber}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#786B5D]">{copy.overallScoreLabel}</p>
              <p dir="ltr" className="mt-1 inline-block font-mono-tabular text-lg font-semibold text-[#8C6B3A]">
                {submittedEval.overallRating}.0 / 5.0
              </p>
            </div>
          </div>

          <p className="mt-5 text-sm text-[#574C3F]">
            {submittedEval.sheetSyncStatus === 'synced'
              ? copy.syncConfirmed
              : copy.syncSavedLocally}
          </p>

          <div className="mt-8">
            <button
              type="button"
              onClick={handleResetForm}
              className="rounded-lg bg-[#141210] px-6 py-3 text-sm font-medium text-[#FAF9F6] transition-colors hover:bg-[#2C2722] whitespace-nowrap shrink-0 min-h-[44px]"
            >
              {copy.submitAnother}
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="pb-20">
      {/* Focused Culinary Tasting Intro (No AI imagery — immediate dish rating flow) */}
      <section className="border-b border-[#E6E0D6] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 py-8 sm:px-8 lg:flex-row lg:items-end lg:py-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#8C6B3A]">
              {copy.heroKicker}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-[1.15] text-[#141210] sm:text-5xl [text-wrap:balance]">
              {copy.heroTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#574C3F] sm:text-base">
              {copy.heroSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-[#ECE6DC] pt-4 lg:border-t-0 lg:pt-0">
            <div className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] px-4 py-3">
              <p className="text-[11px] font-medium text-[#786B5D]">{copy.progressLabel}</p>
              <p dir="ltr" className="mt-0.5 font-mono-tabular text-xl font-semibold text-[#141210]">
                {ratedDishCount} <span className="text-sm font-normal text-[#786B5D]">/ {DENARO_MENU_DISHES.length}</span>
              </p>
            </div>
            <a
              href="#tasting-menu"
              className="inline-flex min-h-[46px] items-center justify-center rounded-lg bg-[#141210] px-6 py-2.5 text-sm font-medium text-[#FAF9F6] transition-colors hover:bg-[#2C2722] whitespace-nowrap shrink-0"
            >
              {copy.heroCta}
            </a>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="mx-auto max-w-7xl px-4 pt-8 sm:px-8">
        {errorMessage && (
          <div
            role="alert"
            className="mb-8 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-5 py-4 text-sm font-medium text-[#991B1B]"
          >
            {errorMessage}
          </div>
        )}

        {/* Guest & Table Details */}
        <section className="rounded-2xl border border-[#E6E0D6] bg-white p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-2 border-b border-[#E6E0D6] pb-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141210]">
                {copy.guestSectionTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#574C3F] sm:text-sm">{copy.guestSectionSubtitle}</p>
            </div>
            <p className="text-xs text-[#786B5D]">{copy.heroMeta}</p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label
                htmlFor="guest-name"
                className="block text-sm font-medium text-[#141210]"
              >
                {copy.guestNameLabel}
              </label>
              <input
                id="guest-name"
                type="text"
                maxLength={80}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={copy.guestNamePlaceholder}
                className="mt-2 h-11 w-full rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 text-sm text-[#141210] placeholder:text-[#9C9286] focus:border-[#B08D57] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="table-number"
                className="block text-sm font-medium text-[#141210]"
              >
                {copy.tableLabel}
              </label>
              <input
                id="table-number"
                type="text"
                maxLength={24}
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder={copy.tablePlaceholder}
                className="mt-2 h-11 w-full rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 text-sm text-[#141210] placeholder:text-[#9C9286] focus:border-[#B08D57] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TABLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTableNumber(preset)}
                    className={`rounded-md border px-2.5 py-1 font-mono-tabular text-xs transition-colors min-h-[32px] whitespace-nowrap shrink-0 ${
                      tableNumber === preset
                        ? 'border-[#141210] bg-[#141210] text-[#FAF9F6]'
                        : 'border-[#E6E0D6] bg-[#FAF9F6] text-[#574C3F] hover:border-[#B08D57]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8-Dish Event Menu Rating Cards (Clean Typographic Menu — Zero AI Photos) */}
        <section id="tasting-menu" className="mt-10 scroll-mt-24">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#141210]">
                {copy.navMenu}
              </h2>
              <p className="mt-1 text-sm text-[#574C3F]">
                {language === 'ar'
                  ? 'قيّم كل طبق تناولته من ١ إلى ٥ نجوم مع إمكانية إضافة ملاحظة مباشرة للشيف.'
                  : 'Rate each dish you tasted from 1 to 5 stars and optionally share a note for the kitchen.'}
              </p>
            </div>

            {/* Course Filter Segmented Control */}
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E6E0D6] bg-white p-1"
              role="tablist"
              aria-label="Course filter"
            >
              {(
                [
                  { key: 'all', label: copy.courseAll },
                  { key: 'cold_meze', label: copy.courseCold },
                  { key: 'hot_meze', label: copy.courseHot },
                  { key: 'main_course', label: copy.courseMain },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={activeCourse === tab.key}
                  onClick={() => setActiveCourse(tab.key)}
                  className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                    activeCourse === tab.key
                      ? 'bg-[#141210] text-[#FAF9F6]'
                      : 'text-[#574C3F] hover:text-[#141210]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {visibleDishes.map((dish) => {
              const dishIndex = DENARO_MENU_DISHES.findIndex((d) => d.id === dish.id) + 1;
              const current = dishRatings[dish.id]?.rating ?? 0;
              const note = dishRatings[dish.id]?.note ?? '';
              const showNote = Boolean(openNotes[dish.id] || note.length > 0);
              const primaryName = language === 'ar' ? dish.nameAr : dish.nameEn;
              const secondaryName = language === 'ar' ? dish.nameEn : dish.nameAr;
              const description = language === 'ar' ? dish.descriptionAr : dish.descriptionEn;
              const courseText = COURSE_LABELS[dish.course][language];

              return (
                <article
                  key={dish.id}
                  data-testid={`dish-card-${dish.id}`}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-6 transition-colors ${
                    current > 0
                      ? 'border-[#B08D57]/70 shadow-[0_1px_10px_rgba(176,141,87,0.08)]'
                      : 'border-[#E6E0D6] hover:border-[#C7BBA9]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#F2EDE4] pb-3 text-xs text-[#786B5D]">
                      <span className="font-medium tracking-wide text-[#8C6B3A]">
                        0{dishIndex}. {courseText}
                      </span>
                      <span dir="ltr" className="inline-block font-mono-tabular font-semibold text-[#8C6B3A]">
                        {current > 0 ? `${current}.0 / 5` : '—'}
                      </span>
                    </div>

                    <h3 className="mt-4 font-display text-2xl font-semibold text-[#141210]">
                      {primaryName}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-[#786B5D]">{secondaryName}</p>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#574C3F]">{description}</p>
                  </div>

                  <div className="mt-5 border-t border-[#F0ECE4] pt-4">
                    <StarRatingInput
                      value={current}
                      onChange={(val) => handleDishStar(dish.id, val)}
                      labelPrefix={primaryName}
                      language={language}
                    />

                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenNotes((prev) => ({
                            ...prev,
                            [dish.id]: !showNote,
                          }))
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#574C3F] hover:text-[#141210] whitespace-nowrap"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>{showNote ? copy.hideNoteToggle : copy.addNoteToggle}</span>
                      </button>

                      {showNote && (
                        <textarea
                          rows={2}
                          maxLength={280}
                          value={note}
                          onChange={(e) => handleDishNote(dish.id, e.target.value)}
                          placeholder={copy.notePlaceholder}
                          aria-label={`${primaryName} tasting note`}
                          className="mt-2 w-full rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141210] placeholder:text-[#9C9286] focus:border-[#B08D57] focus:bg-white focus:outline-none"
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Overall Restaurant Experience */}
        <section
          id="overall-rating"
          className="mt-10 scroll-mt-24 rounded-2xl border border-[#E6E0D6] bg-white p-6 sm:p-8"
        >
          <div className="border-b border-[#E6E0D6] pb-5">
            <h2 className="font-display text-3xl font-semibold text-[#141210]">
              {copy.overallSectionTitle}
            </h2>
            <p className="mt-1 text-sm text-[#574C3F]">{copy.overallSectionSubtitle}</p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-sm font-semibold text-[#141210]">{copy.overallScoreLabel}</p>
              <div className="mt-3">
                <StarRatingInput
                  value={overallRating}
                  onChange={(val) => {
                    setErrorMessage(null);
                    setOverallRating(val);
                  }}
                  labelPrefix={copy.overallScoreLabel}
                  language={language}
                  size="lg"
                />
              </div>

              <div className="mt-8">
                <p className="text-sm font-semibold text-[#141210]">
                  {copy.recommendQuestion}
                </p>
                <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#E6E0D6] bg-[#FAF9F6] p-1">
                  <button
                    type="button"
                    onClick={() => setWouldRecommend(true)}
                    className={`min-h-[40px] rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      wouldRecommend
                        ? 'bg-[#141210] text-[#FAF9F6]'
                        : 'text-[#574C3F] hover:text-[#141210]'
                    }`}
                  >
                    {copy.yes}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWouldRecommend(false)}
                    className={`min-h-[40px] rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      !wouldRecommend
                        ? 'bg-[#141210] text-[#FAF9F6]'
                        : 'text-[#574C3F] hover:text-[#141210]'
                    }`}
                  >
                    {copy.no}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
              {(
                [
                  { key: 'taste', label: copy.aspectTaste },
                  { key: 'service', label: copy.aspectService },
                  { key: 'ambiance', label: copy.aspectAmbiance },
                  { key: 'presentation', label: copy.aspectPresentation },
                ] as const
              ).map((aspect) => (
                <div
                  key={aspect.key}
                  className="rounded-xl border border-[#ECE6DC] bg-[#FAF9F6] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#141210]">{aspect.label}</span>
                    <span dir="ltr" className="inline-block font-mono-tabular text-xs text-[#8C6B3A]">
                      {aspects[aspect.key] > 0 ? `${aspects[aspect.key]}/5` : '—'}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= aspects[aspect.key];
                      return (
                        <button
                          key={star}
                          type="button"
                          aria-label={`${aspect.label}: ${star} / 5`}
                          onClick={() =>
                            setAspects((prev) => ({ ...prev, [aspect.key]: star }))
                          }
                          className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border transition-colors ${
                            active
                              ? 'border-[#B08D57] bg-white text-[#8C6B3A]'
                              : 'border-[#E6E0D6] bg-white text-[#9C9286] hover:border-[#B08D57]/60'
                          }`}
                        >
                          <Star
                            className={`h-4 w-4 ${active ? 'fill-[#B08D57] text-[#B08D57]' : ''}`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Suggestions & Submit */}
        <section
          id="suggestions"
          className="mt-8 scroll-mt-24 rounded-2xl border border-[#E6E0D6] bg-white p-6 sm:p-8"
        >
          <label
            htmlFor="guest-suggestion"
            className="font-display text-2xl font-semibold text-[#141210]"
          >
            {copy.suggestionsTitle}
          </label>
          <p className="mt-1 text-sm text-[#574C3F]">{copy.suggestionsSubtitle}</p>
          <textarea
            id="guest-suggestion"
            rows={4}
            maxLength={1000}
            value={suggestion}
            onChange={(e) => setSuggestion(e.target.value)}
            placeholder={copy.suggestionsPlaceholder}
            className="mt-4 w-full rounded-xl border border-[#D4CBC0] bg-[#FAF9F6] p-4 text-sm text-[#141210] placeholder:text-[#9C9286] focus:border-[#B08D57] focus:bg-white focus:outline-none"
          />

          <div className="mt-6 flex flex-col items-stretch justify-between gap-4 border-t border-[#E6E0D6] pt-6 sm:flex-row sm:items-center">
            <p className="text-xs text-[#786B5D]">
              {copy.progressLabel}:{' '}
              <span dir="ltr" className="inline-block font-mono-tabular font-semibold text-[#141210]">
                {ratedDishCount}/{DENARO_MENU_DISHES.length}
              </span>{' '}
              · {copy.overallScoreLabel}:{' '}
              <span dir="ltr" className="inline-block font-mono-tabular font-semibold text-[#141210]">
                {overallRating > 0 ? `${overallRating}/5` : '—'}
              </span>
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-[#141210] px-8 py-3 text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#2C2722] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? copy.submittingButton : copy.submitButton}
            </button>
          </div>
        </section>
      </form>
    </main>
  );
};
