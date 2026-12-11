import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, metersForPoints } from '../src/shared/krillion';
import { buildCatalogPrompts, catalogAnswerForms } from '../src/shared/promptCatalog';
import { normalize } from '../src/shared/text';
import type { Anime } from '../src/shared/types';

const anime = JSON.parse(readFileSync(new URL('../data/anime.json', import.meta.url), 'utf8')) as Anime[];
const bank = buildCatalogPrompts(anime);
const forms = catalogAnswerForms(anime);

describe('krillion prompt bank', () => {
  it('covers every category with catalog-backed answers and a real rarity curve', () => {
    expect(bank.length).toBeGreaterThanOrEqual(70);
    const ids = new Set(bank.map((prompt) => prompt.id));
    expect(ids.size).toBe(bank.length);
    for (const category of CATEGORIES) {
      expect(bank.filter((prompt) => prompt.category === category.id).length, category.id).toBeGreaterThanOrEqual(5);
    }
    for (const prompt of bank) {
      expect(prompt.prompt.length).toBeGreaterThan(12);
      expect(prompt.hint.length).toBeGreaterThan(8);
      expect(prompt.answers.length).toBeGreaterThanOrEqual(6);
      const points = prompt.answers.map((answer) => answer.points);
      expect(Math.max(...points) - Math.min(...points)).toBeGreaterThanOrEqual(18);
      const seen = new Map<string, string>();
      for (const answer of prompt.answers) {
        expect(answer.points).toBeGreaterThanOrEqual(1);
        expect(answer.points).toBeLessThanOrEqual(100);
        expect(metersForPoints(answer.points)).toBe(answer.points * 10);
        expect(forms.has(normalize(answer.name)), `${prompt.id} name ${answer.name}`).toBe(true);
        for (const form of [answer.name, ...answer.aliases]) {
          const key = normalize(form);
          expect(key.length).toBeGreaterThan(0);
          expect(forms.has(key), `${prompt.id} alias ${form}`).toBe(true);
          const owner = seen.get(key);
          expect(owner === undefined || owner === answer.name).toBe(true);
          seen.set(key, answer.name);
        }
      }
    }
  });
});
