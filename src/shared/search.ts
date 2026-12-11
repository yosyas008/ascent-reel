import { isOneTypo, normalize } from './text';

export interface SearchField {
  text: string;
  /** Higher weight wins ties between title, romaji, and alias. */
  weight: number;
}

/**
 * Rank a catalog entry against a query.
 * Supports English, romaji, native text, abbreviations, and a guarded typo.
 * Returns 0 when nothing matches.
 */
export function searchScore(query: string, fields: SearchField[], popularity = 0): number {
  const q = normalize(query);
  if (!q) return 0;
  const qCompact = q.replace(/ /g, '');
  const tokens = q.split(' ').filter(Boolean);
  let best = 0;

  for (const field of fields) {
    const text = normalize(field.text);
    if (!text) continue;
    const textCompact = text.replace(/ /g, '');
    const weight = field.weight;
    let score = 0;
    if (text === q || textCompact === qCompact) score = 1000 * weight;
    else if (text.startsWith(q) || textCompact.startsWith(qCompact)) score = 780 * weight;
    else if (text.split(' ').some((word) => word.startsWith(q))) score = 700 * weight;
    else if (text.includes(q) || (qCompact.length >= 3 && textCompact.includes(qCompact))) score = 540 * weight;
    else if (qCompact.length >= 4 && isOneTypo(q, text)) score = 460 * weight;
    if (score > best) best = score;
  }

  if (!best && tokens.length > 1 && tokens.every((token) => token.length >= 2)) {
    const hay = fields.map((field) => normalize(field.text)).join(' ');
    if (tokens.every((token) => hay.includes(token))) {
      best = 420 * Math.max(...fields.map((field) => field.weight), 1);
    }
  }

  if (!best) return 0;
  return best + Math.log10(popularity + 10);
}

export function rankSearch<T extends { fields: SearchField[]; popularity: number }>(
  entries: T[],
  query: string,
  limit: number,
): T[] {
  const ranked = entries
    .map((entry) => ({ entry, score: searchScore(query, entry.fields, entry.popularity) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit).map((row) => row.entry);
}
