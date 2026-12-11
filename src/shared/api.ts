import type {
  AnidleMode,
  AnidleRow,
  KnownFacets,
  Ranges,
  Season,
  SearchHit,
} from './types';

export interface AnswerCard {
  id: number;
  title: string;
  romaji: string;
  format: string;
  year: number | null;
  season: string | null;
  episodes: number | null;
  score: number | null;
  studios: string[];
  genres: string[];
  tags: string[];
  synopsis: string;
  cover: string | null;
  characterName: string | null;
  characterRole: string | null;
}

export interface AnidleState {
  sessionId: string;
  mode: AnidleMode;
  solved: boolean;
  gaveUp: boolean;
  guesses: number;
  ranges: Ranges;
  seasonsLeft: Season[];
  known: KnownFacets;
  hints: { tags: string[]; synopsis: string | null; showCover: boolean };
  rows: AnidleRow[];
  answer: AnswerCard | null;
  blurb: string;
}

export interface ClassicState {
  sessionId: string;
  mode: 'screenshot' | 'character' | 'opening' | 'ending';
  variant: 'daily' | 'easy' | 'hard';
  solved: boolean;
  failed: boolean;
  guesses: number;
  limit: number;
  blur: number;
  zoom: number;
  frames: number;
  clipSeconds: number;
  focusX: number;
  focusY: number;
  hasAudio: boolean;
  mediaKind: 'audio' | 'video' | null;
  hints: {
    year: string | null;
    studio: string | null;
    role: string | null;
    trait: string | null;
    series: string | null;
  };
  note: string | null;
  answer: AnswerCard | null;
  tries: string[];
}

export interface KrillionScore {
  name: string;
  points: number;
  meters: number;
  tier: string;
  tierLabel: string;
}

export interface KrillionResult {
  prompt: string;
  categoryLabel: string;
  name: string | null;
  points: number;
  meters: number;
  tierLabel: string | null;
  rarer: KrillionScore[];
}

export interface KrillionState {
  sessionId: string;
  mode: 'daily' | 'unlimited' | 'category';
  category: string;
  untimed: boolean;
  index: number;
  total: number;
  over: boolean;
  prompt: { id: string; category: string; categoryLabel: string; prompt: string; hint: string } | null;
  deadline: number | null;
  totalMeters: number;
  zone: { id: string; label: string; blurb: string };
  best: KrillionScore | null;
  last: {
    matched: boolean;
    reason?: string;
    suggestion?: string;
    suggestions: string[];
    answer?: KrillionScore;
  } | null;
  tick: number;
  results: KrillionResult[];
}

export interface HealthState {
  ok: boolean;
  anime: number;
  anidle: number;
  easy: number;
  hard: number;
  openings: number;
  endings: number;
  prompts: number;
  categories: { id: string; label: string }[];
}

export type { SearchHit };
