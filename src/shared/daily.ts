import type { KrillionPrompt } from './types';
import { hashString, pickIndex } from './text';

export function pickFromPool<T>(pool: T[], seed: string): T {
  return pool[pickIndex(seed, pool.length)];
}

/** Seven prompts, spread across categories, stable for a UTC date. */
export function pickDailyPrompts(prompts: KrillionPrompt[], date: string, count = 7): KrillionPrompt[] {
  if (!prompts.length) return [];
  const byCat = new Map<string, KrillionPrompt[]>();
  for (const prompt of prompts) {
    const list = byCat.get(prompt.category) ?? [];
    list.push(prompt);
    byCat.set(prompt.category, list);
  }
  const cats = [...byCat.keys()].sort();
  const start = hashString(`krillion-rot:${date}`) % cats.length;
  const chosen: KrillionPrompt[] = [];
  const used = new Set<string>();
  for (let i = 0; chosen.length < count && i < cats.length * 2; i += 1) {
    const cat = cats[(start + i) % cats.length];
    const list = (byCat.get(cat) ?? []).filter((prompt) => !used.has(prompt.id));
    if (!list.length) continue;
    const prompt = list[hashString(`krillion:${date}:${cat}:${i}`) % list.length];
    chosen.push(prompt);
    used.add(prompt.id);
  }
  if (chosen.length < count) {
    const rest = prompts
      .filter((prompt) => !used.has(prompt.id))
      .sort((a, b) => hashString(`${date}:${a.id}`) - hashString(`${date}:${b.id}`));
    for (const prompt of rest) {
      if (chosen.length >= count) break;
      chosen.push(prompt);
    }
  }
  return chosen.slice(0, count);
}

export function pickRandomPrompts(
  prompts: KrillionPrompt[],
  count: number,
  rand: () => number = Math.random,
  category?: string | null,
): KrillionPrompt[] {
  let pool = prompts;
  if (category && category !== 'mixed') pool = prompts.filter((prompt) => prompt.category === category);
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const swap = copy[i];
    copy[i] = copy[j];
    copy[j] = swap;
  }
  return copy.slice(0, Math.min(count, copy.length));
}
