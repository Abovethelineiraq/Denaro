import React, { useMemo, useState } from 'react';
import { ExternalLink, Globe, MapPin, RefreshCw, Search, Star } from 'lucide-react';
import { filterExternalReviews } from '../shared/analytics';
import type { ExternalReviewsSnapshot, Language } from '../shared/types';

interface ExternalReviewsPanelProps {
  language: Language;
  token: string;
  staticMode?: boolean;
  snapshot: ExternalReviewsSnapshot | null;
  onSnapshotUpdated: (next: ExternalReviewsSnapshot) => void;
}

export const ExternalReviewsPanel: React.FC<ExternalReviewsPanelProps> = ({
  language,
  token,
  staticMode = false,
  snapshot,
  onSnapshotUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(1);
  const [search, setSearch] = useState<string>('');

  const handleFetchLive = async () => {
    setError(null);
    if (staticMode) {
      setError(
        language === 'ar'
          ? 'سحب مراجعات Google Maps والمنصات يتطلب تشغيل السيرفر (Node.js) مع مفتاح GEMINI_API_KEY.'
          : 'Pulling live Google Maps & web reviews requires running the Node.js backend with GEMINI_API_KEY configured.',
      );
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/owner/external-reviews/refresh', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json()) as {
        externalReviews?: ExternalReviewsSnapshot;
        error?: string;
      };
      if (!res.ok || !data.externalReviews) {
        const isMissingKey =
          res.status === 503 ||
          (typeof data.error === 'string' && data.error.includes('GEMINI_API_KEY'));
        if (isMissingKey && language === 'ar') {
          setError(
            'مفتاح GEMINI_API_KEY غير مضاف على السيرفر حالياً. أضف مفتاح Gemini API في Settings > Secrets لتفعيل السحب المباشر لمراجعات خرائط كوكل والويب.',
          );
          return;
        }
        setError(
          data.error ||
            (language === 'ar'
              ? 'تعذر سحب المراجعات الخارجية حالياً.'
              : 'Unable to fetch external reviews right now.'),
        );
        return;
      }
      onSnapshotUpdated(data.externalReviews);
    } catch {
      setError(
        language === 'ar'
          ? 'حدث خطأ في الاتصال أثناء جلب مراجعات المنصات.'
          : 'Network error fetching external reviews.',
      );
    } finally {
      setLoading(false);
    }
  };

  const uniquePlatforms = useMemo(() => {
    if (!snapshot) return [];
    const set = new Set<string>();
    for (const r of snapshot.reviews) {
      if (r.platform) set.add(r.platform);
    }
    return Array.from(set);
  }, [snapshot]);

  const filteredReviews = useMemo(() => {
    if (!snapshot) return [];
    return filterExternalReviews(snapshot.reviews, {
      platform: platformFilter,
      minRating,
      search,
    });
  }, [snapshot, platformFilter, minRating, search]);

  return (
    <div className="space-y-6">
      {/* Header & Fetch Trigger */}
      <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E6E0D6] pb-5 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#141210]">
              {language === 'ar'
                ? 'مراجعات مطعم دينارو من Google Maps والمنصات الأخرى'
                : 'Denaro Reviews Across Google Maps & Web Platforms'}
            </h2>
            <p className="mt-1 text-sm text-[#574C3F]">
              {language === 'ar'
                ? 'سحب مباشر للتقييمات العامة، الآراء المنشورة، وروابط المصادر من خرائط كوكل ومنصات الطعام.'
                : 'Live grounded ratings, guest review excerpts, and direct source links from Google Maps and dining directories.'}
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleFetchLive}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#141210] px-5 py-2.5 text-xs font-semibold text-[#FAF9F6] transition-colors hover:bg-[#2C2722] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {loading
                ? language === 'ar'
                  ? 'جاري سحب المراجعات...'
                  : 'Fetching Live Reviews...'
                : snapshot
                  ? language === 'ar'
                    ? 'تحديث المراجعات الآن'
                    : 'Refresh Live Reviews'
                  : language === 'ar'
                    ? 'سحب مراجعات Google Maps والويب'
                    : 'Pull Google Maps & Web Reviews'}
            </span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]"
          >
            {error}
          </div>
        )}

        {!snapshot && !loading && (
          <div className="py-12 text-center">
            <Globe className="mx-auto h-8 w-8 text-[#8C6B3A]" />
            <p className="mt-3 font-display text-2xl font-semibold text-[#141210]">
              {language === 'ar'
                ? 'لم يتم سحب المراجعات الخارجية بعد'
                : 'Pull Live Online Reviews for Denaro Restaurant'}
            </p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#574C3F]">
              {language === 'ar'
                ? 'اضغط على زر السحب أعلاه لجلب أحدث تقييمات مطعم دينارو من خرائط كوكل والمنصات الأخرى مع روابط المصادر.'
                : 'Click the button above to gather real-time public ratings and customer comments from Google Maps, TripAdvisor, Restaurant Guru, and web listings.'}
            </p>
          </div>
        )}

        {loading && !snapshot && (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="h-28 animate-pulse rounded-xl border border-[#E6E0D6] bg-[#FAF9F6]" />
            <div className="h-28 animate-pulse rounded-xl border border-[#E6E0D6] bg-[#FAF9F6]" />
            <div className="h-28 animate-pulse rounded-xl border border-[#E6E0D6] bg-[#FAF9F6]" />
          </div>
        )}

        {snapshot && (
          <div className="mt-6 space-y-6">
            {/* Place Header + Timestamp */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#574C3F]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#141210]">
                <MapPin className="h-3.5 w-3.5 text-[#8C6B3A]" />
                {snapshot.placeName} · {snapshot.address}
              </span>
              <span className="font-mono-tabular text-[#786B5D]">
                {language === 'ar' ? 'آخر تحديث:' : 'Last fetched:'}{' '}
                {new Date(snapshot.fetchedAt).toLocaleString()}
              </span>
            </div>

            {/* Platform Score Cards */}
            {snapshot.platformRatings.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {snapshot.platformRatings.map((plat, idx) => (
                  <div
                    key={`${plat.platform}-${idx}`}
                    className="flex flex-col justify-between rounded-xl border border-[#ECE6DC] bg-[#FAF9F6] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#141210]">
                          {plat.platform}
                        </span>
                        {plat.url && (
                          <a
                            href={plat.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C6B3A] hover:underline"
                          >
                            <span>{language === 'ar' ? 'فتح' : 'Open'}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <p dir="ltr" className="mt-2 font-mono-tabular text-2xl font-semibold text-[#8C6B3A]">
                        {plat.rating !== null ? plat.rating.toFixed(1) : '—'}
                        {plat.rating !== null && (
                          <span className="text-sm font-normal text-[#786B5D]">
                            {' '}
                            / {plat.maxRating}
                          </span>
                        )}
                      </p>
                      {plat.reviewCount !== null && (
                        <p className="mt-0.5 font-mono-tabular text-xs text-[#574C3F]">
                          {plat.reviewCount.toLocaleString()}{' '}
                          {language === 'ar' ? 'مراجعة' : 'reviews'}
                        </p>
                      )}
                    </div>
                    {plat.summary && (
                      <p dir="auto" className="mt-2 text-xs leading-relaxed text-[#574C3F]">
                        {plat.summary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Executive Online Reputation Summary */}
            <div className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8C6B3A]">
                {language === 'ar'
                  ? 'ملخص انطباع الضيوف على الإنترنت'
                  : 'Online Guest Reputation Summary'}
              </h3>
              <p dir="auto" className="mt-2 text-sm leading-relaxed text-[#141210]">
                {language === 'ar' ? snapshot.summaryAr : snapshot.summaryEn}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* External Review Filters & Feed */}
      {snapshot && (
        <section className="rounded-2xl border border-[#E6E0D6] bg-white p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E6E0D6] pb-4 md:flex-row md:items-center">
            <div>
              <h3 className="font-display text-2xl font-semibold text-[#141210]">
                {language === 'ar' ? 'المراجعات والتعليقات المسحوبة' : 'Captured Customer Reviews'}
              </h3>
              <p className="mt-0.5 text-xs text-[#574C3F] tabular-nums">
                {filteredReviews.length} / {snapshot.reviews.length}{' '}
                {language === 'ar' ? 'مراجعة معروضة' : 'reviews displayed'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 start-3 h-3.5 w-3.5 text-[#786B5D]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={language === 'ar' ? 'بحث في المراجعات...' : 'Search reviews...'}
                  className="h-10 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] pe-3 ps-8 text-xs text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter external reviews by platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="h-10 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:outline-none"
              >
                <option value="all">
                  {language === 'ar' ? 'جميع المنصات' : 'All Platforms'}
                </option>
                <option value="google">Google Maps</option>
                <option value="other">
                  {language === 'ar' ? 'منصات أخرى' : 'Other Platforms'}
                </option>
                {uniquePlatforms.map((plat) => (
                  <option key={plat} value={plat.toLowerCase()}>
                    {plat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter external reviews by rating"
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="h-10 rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-3 text-xs text-[#141210] focus:border-[#B08D57] focus:outline-none"
              >
                <option value={1}>
                  {language === 'ar' ? 'كل التقييمات' : 'All Stars'}
                </option>
                <option value={4}>{language === 'ar' ? '٤ نجوم فأعلى' : '4+ Stars'}</option>
                <option value={5}>{language === 'ar' ? '٥ نجوم فقط' : '5 Stars'}</option>
              </select>
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#786B5D]">
              {language === 'ar'
                ? 'لا توجد مراجعات فردية مفهرسة مطابقة لهذا الفلتر — يمكنك الاطلاع على روابط المصادر الموثقة أدناه.'
                : 'No individual review excerpts matched this filter — check verified platform links below.'}
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#F0ECE4]">
              {filteredReviews.map((rev) => (
                <article key={rev.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#141210]">{rev.author}</span>
                      <span className="text-[#9C9286]">·</span>
                      <span className="font-medium text-[#8C6B3A]">{rev.platform}</span>
                      {rev.publishedAtText && (
                        <>
                          <span className="text-[#9C9286]">·</span>
                          <span className="text-[#786B5D]">{rev.publishedAtText}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {rev.rating !== null && (
                        <span
                          dir="ltr"
                          className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#8C6B3A]"
                        >
                          <Star className="h-3.5 w-3.5 fill-[#B08D57] text-[#B08D57]" />
                          {rev.rating.toFixed(1)}
                        </span>
                      )}
                      {rev.sourceUrl && (
                        <a
                          href={rev.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#574C3F] hover:text-[#141210] hover:underline"
                        >
                          <span>{language === 'ar' ? 'المصدر' : 'Source'}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <p dir="auto" className="mt-2 text-sm leading-relaxed text-[#141210]">
                    {rev.text}
                  </p>
                </article>
              ))}
            </div>
          )}

          {/* Grounded Sources Links (Required for Google Maps & Search Grounding attribution) */}
          {snapshot.sources.length > 0 && (
            <div className="mt-6 border-t border-[#E6E0D6] pt-5">
              <p className="text-xs font-semibold text-[#141210]">
                {language === 'ar'
                  ? 'المصادر والروابط المباشرة (Google Maps والمنصات)'
                  : 'Verified Source Links (Google Maps & Web Listings)'}
              </p>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {snapshot.sources.map((src) => (
                  <li key={src.uri}>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#ECE6DC] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#141210] transition-colors hover:border-[#B08D57]"
                    >
                      <span className="truncate font-medium">{src.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#8C6B3A]" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
