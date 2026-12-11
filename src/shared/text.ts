/** Fold accents, punctuation, and case so titles and answers compare fairly. */
export function normalize(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/&/g, ' and ')
    .replace(/×/g, 'x')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function compact(input: string): string {
  return normalize(input).replace(/ /g, '');
}

export function levenshtein(a: string, b: string, maxDist = 8): number {
  if (a === b) return 0;
  const aLen = a.length;
  const bLen = b.length;
  if (Math.abs(aLen - bLen) > maxDist) return maxDist + 1;
  if (aLen === 0) return bLen;
  if (bLen === 0) return aLen;

  let prev = new Array<number>(bLen + 1);
  let curr = new Array<number>(bLen + 1);
  for (let j = 0; j <= bLen; j += 1) prev[j] = j;

  for (let i = 1; i <= aLen; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bLen; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      const val = Math.min(del, ins, sub);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[bLen];
}

function sharedPrefix(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i += 1;
  return i;
}

/** One insert, delete, or substitution. Rejects lookalikes such as Naruto/Boruto. */
export function isOneTypo(guess: string, target: string): boolean {
  if (!/^[a-z0-9 ]+$/.test(guess) || !/^[a-z0-9 ]+$/.test(target)) return false;
  if (levenshtein(guess, target, 1) !== 1) return false;
  const longer = Math.max(guess.length, target.length);
  if (longer < 5) return false;
  const prefix = sharedPrefix(guess, target);
  if (prefix >= 3) return true;
  return longer >= 12 && prefix >= 1;
}

export function displayTitle(titles: { english: string | null; romaji: string }): string {
  return titles.english || titles.romaji;
}

export function utcDate(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function shiftDate(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export function hashString(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickIndex(seed: string, size: number): number {
  if (size <= 0) throw new Error('empty pool');
  return hashString(seed) % size;
}
