import { describe, expect, it } from 'vitest';
import { revealStep, classicHints } from '../src/shared/classic';
import { rankSearch, type SearchField } from '../src/shared/search';
import { pickIndex, utcDate } from '../src/shared/text';

interface Entry {
  id: string;
  fields: SearchField[];
  popularity: number;
}

const catalog: Entry[] = [
  {
    id: 'aot',
    popularity: 900000,
    fields: [
      { text: 'Attack on Titan', weight: 1 },
      { text: 'Shingeki no Kyojin', weight: 0.96 },
      { text: 'AoT', weight: 1.05 },
      { text: 'SNK', weight: 1.05 },
    ],
  },
  {
    id: 'fmab',
    popularity: 800000,
    fields: [
      { text: 'Fullmetal Alchemist: Brotherhood', weight: 1 },
      { text: 'Hagane no Renkinjutsushi: Fullmetal Alchemist', weight: 0.96 },
      { text: 'FMAB', weight: 1.05 },
      { text: 'FMA Brotherhood', weight: 1 },
    ],
  },
  {
    id: 'boruto',
    popularity: 400000,
    fields: [
      { text: 'Boruto: Naruto Next Generations', weight: 1 },
      { text: 'Boruto', weight: 1.05 },
    ],
  },
];

describe('search and classic reveal', () => {
  it('finds english titles, romaji, and abbreviations ahead of partial noise', () => {
    expect(rankSearch(catalog, 'aot', 3).map((entry) => entry.id)).toEqual(['aot']);
    expect(rankSearch(catalog, 'shingeki', 3)[0].id).toBe('aot');
    expect(rankSearch(catalog, 'fullmetal brotherhood', 3)[0].id).toBe('fmab');
    expect(rankSearch(catalog, 'fmab', 1)[0].id).toBe('fmab');
    expect(rankSearch(catalog, 'boruto', 1)[0].id).toBe('boruto');
  });

  it('keeps a daily index stable and reveals classic rounds progressively', () => {
    const date = utcDate(new Date('2026-12-11T23:30:00Z'));
    expect(date).toBe('2026-12-11');
    expect(pickIndex(`anidle:${date}`, 50)).toBe(pickIndex(`anidle:${date}`, 50));

    const first = revealStep('screenshot', 'easy', 0);
    const later = revealStep('screenshot', 'easy', 3);
    expect(later.blur).toBeLessThan(first.blur);
    expect(later.frames).toBeGreaterThanOrEqual(first.frames);
    expect(revealStep('screenshot', 'hard', 2).frames).toBe(2);
    expect(revealStep('character', 'easy', 0).frames).toBe(1);
    expect(revealStep('character', 'easy', 2).frames).toBe(3);
    expect(revealStep('opening', 'easy', 0).clipSeconds).toBe(2);
    expect(revealStep('opening', 'easy', 1).clipSeconds).toBe(4);
    expect(revealStep('opening', 'easy', 0).clipSeconds).toBeLessThan(revealStep('opening', 'easy', 4).clipSeconds);
    expect(classicHints('character', 'easy', 1).role).toBe(true);
    expect(classicHints('character', 'hard', 1).role).toBe(false);
    expect(classicHints('character', 'hard', 5).series).toBe(false);
    expect(classicHints('character', 'hard', 5).studio).toBe(true);
    expect(classicHints('opening', 'hard', 3).year).toBe(false);
    expect(classicHints('opening', 'hard', 4).year).toBe(true);
  });
});
