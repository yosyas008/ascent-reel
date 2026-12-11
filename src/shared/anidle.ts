import type {
  AnidleAnime,
  AnidleComparison,
  AnidleMode,
  AnidleRow,
  HintUnlock,
  KnownFacets,
  NumColumn,
  Ranges,
  Season,
  SetColumn,
  TextColumn,
} from './types';
import { displayTitle } from './text';

const SEASONS: Season[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

export function isAnidleAnime(anime: {
  anidle: boolean;
  season: Season | null;
  year: number | null;
  episodes: number | null;
  score: number | null;
}): anime is AnidleAnime {
  return Boolean(anime.anidle && anime.season && anime.year && anime.episodes && anime.score);
}

function compareNum(guess: number, mystery: number): NumColumn {
  if (guess === mystery) return { status: 'exact', value: guess };
  if (mystery > guess) return { status: 'higher', value: guess };
  return { status: 'lower', value: guess };
}

function normItem(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function compareSet(guess: string[], mystery: string[]): SetColumn {
  const g = guess.map((item) => item.trim()).filter(Boolean);
  const mSet = new Set(mystery.map(normItem));
  const gSet = new Set(g.map(normItem));
  const matched = g.filter((item) => mSet.has(normItem(item)));
  const missed = g.filter((item) => !mSet.has(normItem(item)));
  const equal = gSet.size === mSet.size && [...gSet].every((item) => mSet.has(item));
  if (equal) return { status: 'exact', matched, missed: [] };
  if (matched.length) return { status: 'partial', matched, missed };
  return { status: 'miss', matched: [], missed };
}

export function compareAnidle(mystery: AnidleAnime, guess: AnidleAnime): AnidleComparison {
  const correct = mystery.id === guess.id;
  if (correct) {
    const all = (items: string[]): SetColumn => ({ status: 'exact', matched: items, missed: [] });
    return {
      year: { status: 'exact', value: guess.year },
      season: { status: 'exact', value: guess.season },
      episodes: { status: 'exact', value: guess.episodes },
      score: { status: 'exact', value: guess.score },
      studios: all(guess.studios),
      genres: all(guess.genres),
      tags: all(guess.tags),
      correct: true,
    };
  }
  return {
    year: compareNum(guess.year, mystery.year),
    season: {
      status: guess.season === mystery.season ? 'exact' : 'miss',
      value: guess.season,
    } satisfies TextColumn,
    episodes: compareNum(guess.episodes, mystery.episodes),
    score: compareNum(guess.score, mystery.score),
    studios: compareSet(guess.studios, mystery.studios),
    genres: compareSet(guess.genres, mystery.genres),
    tags: compareSet(guess.tags, mystery.tags),
    correct: false,
  };
}

export function buildRow(guess: AnidleAnime, comparison: AnidleComparison): AnidleRow {
  return {
    id: guess.id,
    title: displayTitle(guess.titles),
    cover: guess.cover,
    year: comparison.year,
    season: comparison.season,
    episodes: comparison.episodes,
    score: comparison.score,
    studios: comparison.studios,
    genres: comparison.genres,
    tags: comparison.tags,
  };
}

export function initialRanges(pool: AnidleAnime[]): Ranges {
  if (!pool.length) throw new Error('empty anidle pool');
  const span = (values: number[]): [number, number] => [Math.min(...values), Math.max(...values)];
  return {
    year: span(pool.map((anime) => anime.year)),
    episodes: span(pool.map((anime) => anime.episodes)),
    score: span(pool.map((anime) => anime.score)),
  };
}

export function initialSeasons(pool: AnidleAnime[]): Season[] {
  const present = new Set(pool.map((anime) => anime.season));
  const seasons = SEASONS.filter((season) => present.has(season));
  return seasons.length ? seasons : [...SEASONS];
}

function narrowNum(range: [number, number], value: number, status: NumColumn['status']): [number, number] {
  if (status === 'exact') return [value, value];
  if (status === 'higher') {
    const low = Math.max(range[0], value + 1);
    return low > range[1] ? [range[1], range[1]] : [low, range[1]];
  }
  const high = Math.min(range[1], value - 1);
  return range[0] > high ? [range[0], range[0]] : [range[0], high];
}

export function narrowRanges(ranges: Ranges, guess: AnidleAnime, comparison: AnidleComparison): Ranges {
  return {
    year: narrowNum(ranges.year, guess.year, comparison.year.status),
    episodes: narrowNum(ranges.episodes, guess.episodes, comparison.episodes.status),
    score: narrowNum(ranges.score, guess.score, comparison.score.status),
  };
}

export function narrowSeasons(left: Season[], guessSeason: Season, status: TextColumn['status']): Season[] {
  if (status === 'exact') return [guessSeason];
  const next = left.filter((season) => season !== guessSeason);
  return next.length ? next : left;
}

export function mergeKnown(prev: string[], column: SetColumn): string[] {
  if (column.status === 'miss') return prev;
  const next = new Set(prev);
  for (const item of column.matched) next.add(item);
  return [...next];
}

export function emptyKnown(): KnownFacets {
  return { studios: [], genres: [], tags: [] };
}

export function formatSpan(range: [number, number]): string {
  if (range[0] === range[1]) return String(range[0]);
  return `${range[0]}–${range[1]}`;
}

export function hintUnlock(mode: AnidleMode, guesses: number): HintUnlock {
  if (mode === 'easy') {
    return {
      tagCount: guesses >= 5 ? 4 : guesses >= 3 ? 3 : 0,
      synopsis: guesses >= 4,
      cover: guesses >= 5,
    };
  }
  if (mode === 'hard') {
    let tagCount = 0;
    if (guesses >= 16) tagCount = 2;
    else if (guesses >= 12) tagCount = 1;
    return {
      tagCount,
      synopsis: guesses >= 18,
      cover: guesses >= 20,
    };
  }
  return {
    tagCount: guesses >= 5 ? 2 : 0,
    synopsis: guesses >= 7,
    cover: guesses >= 9,
  };
}

export function materializeHints(mode: AnidleMode, guesses: number, anime: AnidleAnime): {
  tags: string[];
  synopsis: string | null;
  showCover: boolean;
} {
  const unlock = hintUnlock(mode, guesses);
  return {
    tags: anime.tags.slice(0, unlock.tagCount),
    synopsis: unlock.synopsis ? anime.synopsis : null,
    showCover: unlock.cover,
  };
}

export function seasonLabel(season: Season | string): string {
  const name = season.toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
}
