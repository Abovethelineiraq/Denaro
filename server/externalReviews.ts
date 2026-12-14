import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ExternalGroundedSource,
  ExternalPlatformRating,
  ExternalReviewItem,
  ExternalReviewsSnapshot,
} from '../src/shared/types.ts';

const DENARO_ERBIL_COORDS = {
  latitude: 36.199,
  longitude: 44.018,
};

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface RawMapsSnippet {
  text?: string;
  uri?: string;
  author?: string;
}

function extractMapsGrounding(response: unknown): {
  sources: ExternalGroundedSource[];
  snippets: RawMapsSnippet[];
} {
  const sources: ExternalGroundedSource[] = [];
  const snippets: RawMapsSnippet[] = [];
  const seen = new Set<string>();

  const candidates = (
    response as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            maps?: {
              uri?: string;
              title?: string;
              placeAnswerSources?: {
                reviewSnippets?: Array<{
                  content?: string;
                  authorAttribution?: { displayName?: string };
                  googleMapsUri?: string;
                }>;
              };
            };
          }>;
        };
      }>;
    }
  )?.candidates;

  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const chunk of chunks) {
    const maps = chunk.maps;
    if (!maps) continue;
    if (maps.uri && !seen.has(maps.uri)) {
      seen.add(maps.uri);
      sources.push({
        title: maps.title || 'Google Maps — Denaro Restaurant',
        uri: maps.uri,
        kind: 'maps',
      });
    }
    const reviewSnippets = maps.placeAnswerSources?.reviewSnippets ?? [];
    for (const snip of reviewSnippets) {
      if (snip.content && snip.content.trim().length > 0) {
        snippets.push({
          text: snip.content.trim(),
          uri: snip.googleMapsUri || maps.uri,
          author: snip.authorAttribution?.displayName,
        });
      }
    }
  }

  return { sources, snippets };
}

function extractWebGrounding(response: unknown): ExternalGroundedSource[] {
  const sources: ExternalGroundedSource[] = [];
  const seen = new Set<string>();

  const candidates = (
    response as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    }
  )?.candidates;

  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const chunk of chunks) {
    const web = chunk.web;
    if (!web?.uri || seen.has(web.uri)) continue;
    seen.add(web.uri);
    sources.push({
      title: web.title || web.uri,
      uri: web.uri,
      kind: 'web',
    });
  }
  return sources;
}

export async function fetchLiveDenaroExternalReviews(): Promise<ExternalReviewsSnapshot> {
  const ai = createGeminiClient();

  const [mapsResult, searchResult] = await Promise.allSettled([
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        'Find Denaro Restaurant at World Trade Centre, Gulan Street, Erbil, Kurdistan Region, Iraq on Google Maps. Report its exact Google Maps rating score, total review count, address, opening hours/highlights, and any specific customer review opinions or review snippets available on Google Maps. Only report facts actually found in Google Maps grounding.',
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: DENARO_ERBIL_COORDS,
          },
        },
      },
    }),
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        'Search the web for customer reviews, star ratings, and public review counts for "Denaro Restaurant" in Erbil (World Trade Centre, Gulan St, denarorestaurant.com) across Google Maps, TripAdvisor, Restaurant Guru, Facebook, Instagram, Foodics, or dining directories. Extract exact ratings, review counts, and real guest review quotes/summaries with their platform name and URLs. Do not invent any rating or review that is not present in search results.',
      config: {
        tools: [{ googleSearch: {} }],
      },
    }),
  ]);

  const mapsResponse = mapsResult.status === 'fulfilled' ? mapsResult.value : null;
  const searchResponse = searchResult.status === 'fulfilled' ? searchResult.value : null;

  if (!mapsResponse && !searchResponse) {
    const firstErr =
      mapsResult.status === 'rejected'
        ? mapsResult.reason
        : searchResult.status === 'rejected'
          ? searchResult.reason
          : new Error('Unable to reach review grounding services.');
    throw firstErr instanceof Error ? firstErr : new Error(String(firstErr));
  }

  const mapsText = mapsResponse?.text?.trim() || '';
  const searchText = searchResponse?.text?.trim() || '';
  const { sources: mapsSources, snippets: mapsSnippets } = mapsResponse
    ? extractMapsGrounding(mapsResponse)
    : { sources: [], snippets: [] };
  const webSources = searchResponse ? extractWebGrounding(searchResponse) : [];

  const combinedSourcesMap = new Map<string, ExternalGroundedSource>();
  for (const src of [...mapsSources, ...webSources]) {
    if (!combinedSourcesMap.has(src.uri)) {
      combinedSourcesMap.set(src.uri, src);
    }
  }
  const sources = Array.from(combinedSourcesMap.values());

  const normalizationPrompt = `
You are a strict data extractor for the Denaro Restaurant Owner Dashboard.
Convert ONLY the grounded research below into structured JSON.
CRITICAL RULES:
- NEVER invent, fabricate, or guess reviewer names, review quotes, star scores, or review counts.
- Only include a platform rating if a numeric rating or review count is explicitly stated in the grounded text or metadata.
- Only include review items if actual customer quotes, review snippets, or documented platform feedback appear in the grounded text or Maps snippets.
- If author name is unknown in a snippet, use "Google Maps Guest" or "<Platform> Reviewer".
- Write concise bilingual executive summaries (summaryEn in English, summaryAr in Arabic) summarizing what diners highlight online (or clearly stating if limited review text was indexed).

GROUNDED GOOGLE MAPS TEXT:
${mapsText || '(none)'}

GROUNDED GOOGLE MAPS REVIEW SNIPPETS:
${JSON.stringify(mapsSnippets)}

GROUNDED WEB SEARCH TEXT (TripAdvisor, Restaurant Guru, Facebook, Instagram, Google Maps, etc.):
${searchText || '(none)'}

VERIFIED GROUNDED SOURCE URLS:
${JSON.stringify(sources)}
`.trim();

  const structuredResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: normalizationPrompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          placeName: { type: Type.STRING },
          address: { type: Type.STRING },
          summaryEn: { type: Type.STRING },
          summaryAr: { type: Type.STRING },
          platformRatings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                platform: { type: Type.STRING },
                rating: { type: Type.NUMBER },
                maxRating: { type: Type.NUMBER },
                reviewCount: { type: Type.INTEGER },
                url: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ['platform'],
            },
          },
          reviews: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                platform: { type: Type.STRING },
                author: { type: Type.STRING },
                rating: { type: Type.NUMBER },
                publishedAtText: { type: Type.STRING },
                text: { type: Type.STRING },
                sentiment: { type: Type.STRING },
                sourceUrl: { type: Type.STRING },
              },
              required: ['platform', 'text'],
            },
          },
        },
        required: ['placeName', 'address', 'summaryEn', 'summaryAr', 'platformRatings', 'reviews'],
      },
    },
  });

  const rawJson = (structuredResponse.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as {
    placeName?: string;
    address?: string;
    summaryEn?: string;
    summaryAr?: string;
    platformRatings?: Array<Partial<ExternalPlatformRating>>;
    reviews?: Array<Partial<ExternalReviewItem>>;
  };

  const platformRatings: ExternalPlatformRating[] = Array.isArray(parsed.platformRatings)
    ? parsed.platformRatings
        .filter((p) => typeof p.platform === 'string' && p.platform.trim().length > 0)
        .map((p) => ({
          platform: p.platform!.trim(),
          rating: typeof p.rating === 'number' && Number.isFinite(p.rating) ? p.rating : null,
          maxRating:
            typeof p.maxRating === 'number' && p.maxRating > 0 ? p.maxRating : 5,
          reviewCount:
            typeof p.reviewCount === 'number' && Number.isFinite(p.reviewCount)
              ? Math.round(p.reviewCount)
              : null,
          url: typeof p.url === 'string' && p.url.startsWith('http') ? p.url : undefined,
          summary: typeof p.summary === 'string' ? p.summary.trim() : undefined,
        }))
    : [];

  const rawReviews: ExternalReviewItem[] = Array.isArray(parsed.reviews)
    ? parsed.reviews
        .filter((r) => typeof r.text === 'string' && r.text.trim().length > 0)
        .map((r, idx) => {
          const sentiment =
            r.sentiment === 'negative' || r.sentiment === 'mixed' ? r.sentiment : 'positive';
          return {
            id: `ext-${idx + 1}`,
            platform: (r.platform || 'Google Maps').trim(),
            author: (r.author || 'Verified Guest').trim(),
            rating:
              typeof r.rating === 'number' && Number.isFinite(r.rating) && r.rating > 0
                ? Math.min(5, Math.max(1, r.rating))
                : null,
            publishedAtText: (r.publishedAtText || '').trim(),
            text: r.text!.trim(),
            sentiment,
            sourceUrl:
              typeof r.sourceUrl === 'string' && r.sourceUrl.startsWith('http')
                ? r.sourceUrl
                : mapsSources[0]?.uri || sources[0]?.uri,
          };
        })
    : [];

  const existingTexts = new Set(rawReviews.map((r) => r.text.toLowerCase().slice(0, 48)));
  mapsSnippets.forEach((snip, idx) => {
    const snippetText = snip.text?.trim();
    if (!snippetText) return;
    if (existingTexts.has(snippetText.toLowerCase().slice(0, 48))) return;
    existingTexts.add(snippetText.toLowerCase().slice(0, 48));
    rawReviews.push({
      id: `maps-snip-${idx + 1}`,
      platform: 'Google Maps',
      author: snip.author || 'Google Maps Reviewer',
      rating: null,
      publishedAtText: '',
      text: snippetText,
      sentiment: 'positive',
      sourceUrl: snip.uri || mapsSources[0]?.uri,
    });
  });

  return {
    placeName: parsed.placeName?.trim() || 'Denaro Restaurant',
    address: parsed.address?.trim() || 'World Trade Centre, Gulan St, Erbil',
    summaryEn:
      parsed.summaryEn?.trim() ||
      'Live review data retrieved from Google Maps and public web listings.',
    summaryAr:
      parsed.summaryAr?.trim() ||
      'تم سحب ملخص التقييمات المباشرة من خرائط كوكل ومنصات المراجعة العامة.',
    platformRatings,
    reviews: rawReviews,
    sources,
    fetchedAt: new Date().toISOString(),
  };
}
