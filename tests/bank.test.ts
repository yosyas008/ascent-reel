import { describe, expect, it } from 'vitest';
import { prompts } from '../data/krillion.mjs';
import { CATEGORIES, metersForPoints } from '../src/shared/krillion';
import { normalize } from '../src/shared/text';
import type { KrillionPrompt } from '../src/shared/types';

const bank = prompts as KrillionPrompt[];

describe('krillion prompt bank', () => {
  it('covers every category with a real rarity curve', () => {
    expect(bank.length).toBeGreaterThanOrEqual(70);
    const ids = new Set(bank.map((prompt) => prompt.id));
    expect(ids.size).toBe(bank.length);
    for (const category of CATEGORIES) {
      expect(bank.filter((prompt) => prompt.category === category.id).length).toBeGreaterThanOrEqual(5);
    }
    for (const prompt of bank) {
      expect(prompt.prompt.length).toBeGreaterThan(12);
      expect(prompt.hint.length).toBeGreaterThan(8);
      expect(prompt.answers.length).toBeGreaterThanOrEqual(4);
      const points = prompt.answers.map((answer) => answer.points);
      expect(Math.max(...points) - Math.min(...points)).toBeGreaterThanOrEqual(18);
      const seen = new Map<string, string>();
      for (const answer of prompt.answers) {
        expect(answer.points).toBeGreaterThanOrEqual(1);
        expect(answer.points).toBeLessThanOrEqual(100);
        expect(metersForPoints(answer.points)).toBe(answer.points * 10);
        for (const form of [answer.name, ...answer.aliases]) {
          const key = normalize(form);
          expect(key.length).toBeGreaterThan(0);
          const owner = seen.get(key);
          expect(owner === undefined || owner === answer.name).toBe(true);
          seen.set(key, answer.name);
        }
      }
    }
  });
});