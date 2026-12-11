import { evaluateAnswer, matchCatalog, pointsForSignal, scoreNamed, type ScoredAnswer } from '../shared/krillion';
import type { Anime, KrillionAnswer } from '../shared/types';

const QUERY = `query ($search: String) {
  Page(perPage: 5) {
    media(search: $search, type: ANIME, isAdult: false) {
      id
      title { romaji english native }
      synonyms
      format
      seasonYear
      episodes
      popularity
      favourites
      genres
      tags { name rank }
      studios(isMain: true) { nodes { name } }
    }
  }
}`;

const cache = new Map<string, Anime[]>();

function asAnime(media: {
  id: number;
  title?: { romaji?: string | null; english?: string | null; native?: string | null };
  synonyms?: string[];
  format?: string;
  seasonYear?: number | null;
  episodes?: number | null;
  popularity?: number;
  favourites?: number;
  genres?: string[];
  tags?: { name: string; rank: number }[];
  studios?: { nodes?: { name: string }[] };
}): Anime | null {
  const romaji = media.title?.romaji || media.title?.english || '';
  if (!romaji) return null;
  return {
    id: media.id,
    titles: { romaji, english: media.title?.english || null, native: media.title?.native || null },
    aliases: (media.synonyms || []).slice(0, 8),
    format: media.format || 'TV',
    season: null,
    year: media.seasonYear ?? null,
    episodes: media.episodes ?? null,
    score: null,
    popularity: media.popularity || 0,
    favourites: media.favourites || 0,
    studios: (media.studios?.nodes || []).map((node) => node.name).filter(Boolean),
    genres: media.genres || [],
    tags: (media.tags || []).filter((tag) => tag.rank >= 45).map((tag) => tag.name),
    cover: null,
    banner: null,
    color: null,
    synopsis: '',
    characters: [],
    anidle: false,
  };
}

async function searchAnilist(text: string): Promise<Anime[]> {
  const key = text.trim().toLowerCase();
  const cached = cache.get(key);
  if (cached) return cached;
  try {
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { search: text.trim() } }),
      signal: AbortSignal.timeout(1800),
    });
    if (!response.ok) return [];
    const json = (await response.json()) as { data?: { Page?: { media?: Parameters<typeof asAnime>[0][] } } };
    const found = (json.data?.Page?.media || []).map(asAnime).filter((item): item is Anime => Boolean(item));
    cache.set(key, found);
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    return found;
  } catch {
    return [];
  }
}

export async function resolveKrillionGuess(
  text: string,
  answers: KrillionAnswer[],
  accept: ((anime: Anime) => boolean) | undefined,
  catalog: Anime[],
  already: ScoredAnswer | null,
): Promise<ReturnType<typeof evaluateAnswer>> {
  const local = evaluateAnswer(text, answers, already);
  if (local.matched || local.reason === 'duplicate' || local.reason === 'weaker' || local.reason === 'empty' || !accept) return local;
  const catalogHit = matchCatalog(text, catalog, accept, already);
  if (catalogHit.matched || catalogHit.reason === 'duplicate' || catalogHit.reason === 'weaker') return catalogHit;
  if (process.env.NODE_ENV === 'test') return local;
  const live = await searchAnilist(text);
  const hit = matchCatalog(text, live, accept, already);
  if (hit.matched && hit.answer) {
    const show = live.find((item) => (item.titles.english || item.titles.romaji) === hit.answer?.name);
    if (show) {
      return { ...hit, answer: scoreNamed(hit.answer.name, pointsForSignal(show.favourites, show.popularity)) };
    }
  }
  return local;
}
