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
  { blur: 1, zoom: 1.06, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1.02, frames: 2, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 2, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
];

const SCREEN_HARD: RevealStep[] = [
  { blur: 3, zoom: 1.14, frames: 1, clipSeconds: 0 },
  { blur: 1, zoom: 1.06, frames: 1, clipSeconds: 0 },
  { blur: 0, zoom: 1.02, frames: 2, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 2, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
  { blur: 0, zoom: 1, frames: 3, clipSeconds: 0 },
];

const AUDIO_CLIP = [2, 4, 7, 12, 20, 30];

export function revealStep(mode: ClassicMode, variant: ClassicVariant, wrongGuesses: number): RevealStep {
  const index = Math.max(0, Math.min(5, wrongGuesses));
  if (mode === 'opening' || mode === 'ending') {
    const delay = variant === 'hard' ? 1 : 0;
    const clip = AUDIO_CLIP[Math.max(0, Math.min(AUDIO_CLIP.length - 1, index - delay))];
    return { blur: 0, zoom: 1, frames: 0, clipSeconds: variant === 'hard' && index === 0 ? 1 : clip };
  }
  if (mode === 'character') {
    return { blur: 0, zoom: 1, frames: Math.min(4, 1 + index), clipSeconds: 0 };
  }
  const table = variant === 'hard' ? SCREEN_HARD : SCREEN_EASY;
  return table[index];
}

/** Banner first, then cast portraits. Covers print the title, so they are only a last resort. */
export function sceneStill(input: { banner: string | null; cover: string | null; portraits: Array<string | null> }): string[] {
  const urls: string[] = [];
  if (input.banner) urls.push(input.banner);
  for (const portrait of input.portraits) {
    if (portrait && !urls.includes(portrait)) urls.push(portrait);
  }
  if (!urls.length && input.cover) urls.push(input.cover);
  return urls.slice(0, 4);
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
      role: wrongGuesses >= (hard ? 2 : 1),
      trait: wrongGuesses >= (hard ? 3 : easy ? 2 : 2),
      series: false,
      year: wrongGuesses >= (hard ? 3 : easy ? 2 : 2),
      studio: wrongGuesses >= (hard ? 5 : easy ? 3 : 4),
    };
  }
  return {
    role: false,
    trait: wrongGuesses >= (hard ? 4 : easy ? 2 : 3),
    series: false,
    year: wrongGuesses >= (hard ? 4 : easy ? 2 : 3),
    studio: wrongGuesses >= (hard ? 5 : easy ? 3 : 4),
  };
}

export const CLASSIC_GUESS_LIMIT = 6;
