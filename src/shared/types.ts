export type Season = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export interface Character {
  id: number;
  name: string;
  native: string;
  aliases: string[];
  role: 'MAIN' | 'SUPPORTING' | 'BACKGROUND';
  image: string | null;
}

export interface Anime {
  id: number;
  titles: { romaji: string; english: string | null; native: string | null };
  aliases: string[];
  format: string;
  season: Season | null;
  year: number | null;
  episodes: number | null;
  score: number | null;
  popularity: number;
  favourites: number;
  studios: string[];
  genres: string[];
  tags: string[];
  cover: string | null;
  banner: string | null;
  color: string | null;
  synopsis: string;
  characters: Character[];
  anidle: boolean;
}

export interface AnidleAnime extends Anime {
  season: Season;
  year: number;
  episodes: number;
  score: number;
  anidle: true;
}

export type NumStatus = 'exact' | 'higher' | 'lower';
export type SetStatus = 'exact' | 'partial' | 'miss';

export interface NumColumn {
  status: NumStatus;
  value: number;
}

export interface TextColumn {
  status: 'exact' | 'miss';
  value: string;
}

export interface SetColumn {
  status: SetStatus;
  matched: string[];
  missed: string[];
}

export interface AnidleComparison {
  year: NumColumn;
  season: TextColumn;
  episodes: NumColumn;
  score: NumColumn;
  studios: SetColumn;
  genres: SetColumn;
  tags: SetColumn;
  correct: boolean;
}

export interface AnidleRow {
  id: number;
  title: string;
  cover: string | null;
  year: NumColumn;
  season: TextColumn;
  episodes: NumColumn;
  score: NumColumn;
  studios: SetColumn;
  genres: SetColumn;
  tags: SetColumn;
}

export interface Ranges {
  year: [number, number];
  episodes: [number, number];
  score: [number, number];
}

export interface KnownFacets {
  studios: string[];
  genres: string[];
  tags: string[];
}

export type AnidleMode = 'daily' | 'easy' | 'hard';

export interface HintUnlock {
  tagCount: number;
  synopsis: boolean;
  cover: boolean;
}

export interface KrillionAnswer {
  name: string;
  aliases: string[];
  points: number;
}

export interface KrillionPrompt {
  id: string;
  category: string;
  prompt: string;
  hint: string;
  answers: KrillionAnswer[];
  /** Server-only predicate. Not sent to the browser. */
  accept?: (anime: Anime) => boolean;
}

export interface KrillionPromptPublic {
  id: string;
  category: string;
  prompt: string;
  hint: string;
}

export type GameMode =
  | 'anidle-easy'
  | 'anidle-hard'
  | 'krillion'
  | 'screenshot'
  | 'character'
  | 'opening'
  | 'ending';

export type Phase = 'lobby' | 'playing' | 'reveal' | 'finished';

export interface PersonalView {
  blur: number;
  zoom: number;
  frames: number;
  clipSeconds: number;
  extraHints: string[];
}

export interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  image: string | null;
  kind: 'anime' | 'character';
}
