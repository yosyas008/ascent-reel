export type ClassicMode = 'screenshot' | 'character' | 'opening' | 'ending';
export type ClassicVariant = 'daily' | 'easy' | 'hard';

export interface RevealStep {
  blur: number;
  zoom: number;
  frames: number;
  clipSeconds: number;
}

// One scene still, softly cropped. Blur stays at or under 8px and zoom at or under 1.45
// so the frame stays recognizable. Extra frames used to pull in cover art and leak the title.
const SCREEN_EASY: RevealStep[] = [
  { blur: 1, zoom: 1.08, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1.04, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
];

const SCREEN_HARD: RevealStep[] = [
  { blur: 3, zoom: 1.16, frames: 1, clipSeconds: 0 },
  { blur: 2, zoom: 1.1, frames: 1, clipSeconds: 0 },
  { blur: 1, zoom: 1.05, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 },
];

const AUDIO_CLIP = [3, 5, 8, 12, 18, 30];

export function revealStep(mode: ClassicMode, variant: ClassicVariant, wrongGuesses: number): RevealStep {
  const index = Math.max(0, Math.min(5, wrongGuesses));
  if (mode === 'opening' || mode === 'ending') {
    const delay = variant === 'hard' ? 1 : 0;
    const clip = AUDIO_CLIP[Math.max(0, Math.min(AUDIO_CLIP.length - 1, index - delay))];
    return { blur: 0, zoom: 1, frames: 0, clipSeconds: variant === 'hard' && index === 0 ? 2 : clip };
  }
  if (mode === 'character') {
    return { blur: 0, zoom: 1, frames: 1, clipSeconds: 0 };
  }
  const table = variant === 'hard' ? SCREEN_HARD : SCREEN_EASY;
  return table[index];
}

/** Prefer a banner still. Covers usually print the title, so they are the last resort. */
export function sceneStill(input: { banner: string | null; cover: string | null; portraits: Array<string | null> }): string[] {
  if (input.banner) return [input.banner];
  const portrait = input.portraits.find((url): url is string => Boolean(url));
  if (portrait) return [portrait];
  return input.cover ? [input.cover] : [];
}

export interface ClassicHints {
  role: boolean;
  trait: boolean;
  series: boolean;
  year: boolean;
  studio: boolean;
}

export function classicHints(mode: ClassicMode, variant: ClassicVariant, wrongGuesses: number): ClassicHints {
  const easy = variant === 'easy';
  const hard = variant === 'hard';
  if (mode === 'character') {
    return {
      role: wrongGuesses >= (hard ? 3 : easy ? 1 : 2),
      trait: wrongGuesses >= (hard ? 4 : easy ? 2 : 3),
      series: wrongGuesses >= (hard ? 5 : easy ? 3 : 4),
      year: false,
      studio: false,
    };
  }
  return {
    role: false,
    trait: false,
    series: false,
    year: wrongGuesses >= (hard ? 4 : easy ? 2 : 3),
    studio: wrongGuesses >= (hard ? 5 : easy ? 3 : 4),
  };
}

export const CLASSIC_GUESS_LIMIT = 6;
