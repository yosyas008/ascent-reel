import type { KrillionAnswer, KrillionPrompt } from './types';
import { compact, isOneTypo, levenshtein, normalize } from './text';

export const CATEGORIES = [
  { id: 'shonen', label: 'Shonen & Battle Action' },
  { id: 'newgen', label: 'New-Gen' },
  { id: 'onepiece', label: 'One Piece' },
  { id: 'naruto', label: 'Naruto' },
  { id: 'legends', label: 'Dragon Ball, Bleach & HxH' },
  { id: 'isekai', label: 'Isekai & Fantasy' },
  { id: 'ghibli', label: 'Ghibli & Movies' },
  { id: 'openings', label: 'Openings & OST' },
  { id: 'romance', label: 'Romance & Slice of Life' },
  { id: 'seinen', label: 'Seinen & Classics' },
  { id: 'villains', label: 'Villains & Power Systems' },
  { id: 'craft', label: 'Characters & Studios' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const TIERS = [
  { id: 'mainstream', label: 'Mainstream Pick', min: 1, max: 16, blurb: 'The answer everyone reaches for.' },
  { id: 'seasonal', label: 'Seasonal Hit', min: 17, max: 33, blurb: 'A strong, current fan answer.' },
  { id: 'veteran', label: 'Veteran Otaku', min: 34, max: 50, blurb: 'You stayed for the whole cour.' },
  { id: 'sakuga', label: 'Sakuga Cut', min: 51, max: 67, blurb: 'A cut only the dedicated still name.' },
  { id: 'shrine', label: 'Shrine Master', min: 68, max: 84, blurb: 'Shrine-worthy recall.' },
  { id: 'celestial', label: 'Celestial Peak', min: 85, max: 100, blurb: 'Almost nobody lands this.' },
] as const;

export type TierId = (typeof TIERS)[number]['id'];

export const KRILLION_SECONDS = 25;

export const ZONES = [
  { id: 'sunlight', label: 'Sunlight Zone', min: 0, blurb: 'The surface is crowded. Most answers never leave the light.' },
  { id: 'twilight', label: 'Twilight Zone', min: 1400, blurb: 'The light fades. You are past the obvious answers.' },
  { id: 'midnight', label: 'Midnight Zone', min: 2400, blurb: 'No sunlight down here. The deep cuts are showing.' },
  { id: 'abyss', label: 'Abyssal Zone', min: 3400, blurb: '3,400m and down. The dark keeps your name.' },
  { id: 'hadal', label: 'Hadal Trench', min: 5200, blurb: '5,200m and down. Almost nobody sinks this far.' },
] as const;

export function metersForPoints(points: number): number {
  const clamped = Math.max(1, Math.min(100, Math.round(points)));
  return clamped * 10;
}

export function tierForPoints(points: number): (typeof TIERS)[number] {
  return TIERS.find((tier) => points >= tier.min && points <= tier.max) ?? TIERS[0];
}

export function zoneForMeters(meters: number): (typeof ZONES)[number] {
  let zone: (typeof ZONES)[number] = ZONES[0];
  for (const candidate of ZONES) {
    if (meters >= candidate.min) zone = candidate;
  }
  return zone;
}

export function categoryLabel(id: string): string {
  return CATEGORIES.find((category) => category.id === id)?.label ?? id;
}

export interface ScoredAnswer {
  name: string;
  points: number;
  meters: number;
  tier: TierId;
  tierLabel: string;
}

export interface EvalResult {
  matched: boolean;
  reason?: 'empty' | 'duplicate' | 'weaker' | 'miss';
  via?: 'exact' | 'typo' | 'prefix' | 'token';
  suggestion?: string;
  suggestions: string[];
  answer?: ScoredAnswer;
}

function toScored(answer: KrillionAnswer): ScoredAnswer {
  const tier = tierForPoints(answer.points);
  return {
    name: answer.name,
    points: answer.points,
    meters: metersForPoints(answer.points),
    tier: tier.id,
    tierLabel: tier.label,
  };
}

interface Form {
  answer: KrillionAnswer;
  norm: string;
  compact: string;
  tokens: string[];
}

function formsOf(answers: KrillionAnswer[]): Form[] {
  const forms: Form[] = [];
  for (const answer of answers) {
    for (const raw of [answer.name, ...answer.aliases]) {
      const norm = normalize(raw);
      if (!norm) continue;
      forms.push({
        answer,
        norm,
        compact: norm.replace(/ /g, ''),
        tokens: norm.split(' ').filter((token) => token.length >= 4),
      });
    }
  }
  return forms;
}

function bestAnswer(list: KrillionAnswer[]): KrillionAnswer | null {
  if (!list.length) return null;
  return list.reduce((best, answer) => (answer.points > best.points ? answer : best));
}

function decide(answer: KrillionAnswer, already: ScoredAnswer | null, via: EvalResult['via']): EvalResult {
  if (already && normalize(already.name) === normalize(answer.name)) {
    return { matched: false, reason: 'duplicate', suggestions: [] };
  }
  if (already && answer.points <= already.points) {
    return { matched: false, reason: 'weaker', suggestions: [], answer: toScored(answer) };
  }
  return { matched: true, via, suggestions: [], answer: toScored(answer) };
}

/**
 * Match a free-text Krillion answer.
 * Exact titles, aliases, punctuation-insensitive forms, and a guarded 1-character typo all count.
 * Near misses come back as clickable suggestions and do not score.
 */
export function evaluateAnswer(
  input: string,
  answers: KrillionAnswer[],
  already: ScoredAnswer | null = null,
): EvalResult {
  const norm = normalize(input);
  const squeezed = compact(input);
  if (!norm) return { matched: false, reason: 'empty', suggestions: [] };

  const forms = formsOf(answers);
  const exact = forms.filter((form) => form.norm === norm || form.compact === squeezed);
  const exactAnswer = bestAnswer(exact.map((form) => form.answer));
  if (exactAnswer) return decide(exactAnswer, already, 'exact');

  const typoHits: KrillionAnswer[] = [];
  const near: { answer: KrillionAnswer; dist: number }[] = [];
  for (const form of forms) {
    if (!/^[a-z0-9 ]+$/.test(form.norm) || !/^[a-z0-9 ]+$/.test(norm)) continue;
    const dist = levenshtein(norm, form.norm, 2);
    if (dist === 1 && isOneTypo(norm, form.norm)) typoHits.push(form.answer);
    else if (dist > 0 && dist <= 2 && Math.min(norm.length, form.norm.length) >= 5) {
      near.push({ answer: form.answer, dist });
    }
  }
  const typoAnswer = bestAnswer(typoHits);
  if (typoAnswer) return decide(typoAnswer, already, 'typo');

  if (squeezed.length >= 5) {
    const prefixHits = new Map<string, KrillionAnswer>();
    for (const form of forms) {
      if (form.compact.startsWith(squeezed) && form.compact !== squeezed) {
        prefixHits.set(form.answer.name, form.answer);
      }
    }
    if (prefixHits.size === 1) {
      return decide([...prefixHits.values()][0], already, 'prefix');
    }
  }

  if (!norm.includes(' ') && norm.length >= 4) {
    const tokenHits = new Map<string, KrillionAnswer>();
    for (const form of forms) {
      if (form.tokens.includes(norm)) tokenHits.set(form.answer.name, form.answer);
    }
    if (tokenHits.size === 1) {
      return decide([...tokenHits.values()][0], already, 'token');
    }
  }

  near.sort((a, b) => a.dist - b.dist || b.answer.points - a.answer.points);
  const suggestions: string[] = [];
  for (const hit of near) {
    if (!suggestions.includes(hit.answer.name)) suggestions.push(hit.answer.name);
    if (suggestions.length === 3) break;
  }
  return {
    matched: false,
    reason: 'miss',
    suggestions,
    suggestion: suggestions[0],
  };
}

export function rarerAnswers(prompt: KrillionPrompt, points: number, limit = 3): ScoredAnswer[] {
  return [...prompt.answers]
    .filter((answer) => answer.points > points)
    .sort((a, b) => b.points - a.points)
    .slice(0, limit)
    .map(toScored);
}

export const MAX_PROMPT_METERS = 1000;
export const MAX_RUN_METERS = 7000;
