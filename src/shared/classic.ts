export type ClassicMode = 'screenshot' | 'character' | 'opening' | 'ending';
export type ClassicVariant = 'daily' | 'easy' | 'hard';

export interface RevealStep {
  blur: number;
  zoom: number;
  frames: number;
  clipSeconds: number;
}

const SCREEN_EASY: RevealStep[] = [
  { blur: 14, zoom: 2.2, frames: 1, clipSeconds: 0 },
  { blur: 8, zoom: 1.7, frames: 2, clipSeconds: 0 },
  { blur: 4, zoom: 1.35, frames: 2, clipSeconds: 0 },
  { blur: 1, zoom: 1.12, frames: 3, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
];

const SCREEN_HARD: RevealStep[] = [
  { blur: 22, zoom: 3, frames: 1, clipSeconds: 0 },
  { blur: 18, zoom: 2.6, frames: 1, clipSeconds: 0 },
  { blur: 14, zoom: 2.2, frames: 1, clipSeconds: 0 },
  { blur: 9, zoom: 1.7, frames: 2, clipSeconds: 0 },
  { blur: 4, zoom: 1.3, frames: 2, clipSeconds: 0 },
  { blur: 1, zoom: 1.08, frames: 3, clipSeconds: 0 },
];

const AUDIO_CLIP = [3, 5, 8, 12, 18, 30];

export function revealStep(mode: ClassicMode, variant: ClassicVariant, wrongGuesses: number): RevealStep {
  const index = Math.max(0, Math.min(5, wrongGuesses));
  if (mode === 'opening' || mode === 'ending') {
    const delay = variant === 'hard' ? 1 : 0;
    const clip = AUDIO_CLIP[Math.max(0, Math.min(AUDIO_CLIP.length - 1, index - delay))];
    return { blur: 0, zoom: 1, frames: 0, clipSeconds: variant === 'hard' && index === 0 ? 2 : clip };
  }
  const table = variant === 'hard' ? SCREEN_HARD : SCREEN_EASY;
  const step = table[index];
  if (mode === 'character') {
    return { ...step, frames: 1, zoom: Math.max(1, step.zoom - 0.2) };
  }
  return step;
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
