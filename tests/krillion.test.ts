import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { pickDailyPrompts } from '../src/shared/daily';
import { buildCatalogPrompts } from '../src/shared/promptCatalog';
import type { Anime, KrillionPrompt } from '../src/shared/types';
import {
  MAX_PROMPT_METERS,
  MAX_RUN_METERS,
  evaluateAnswer,
  matchCatalog,
  metersForPoints,
  rarerAnswers,
  tierForPoints,
  zoneForMeters,
} from '../src/shared/krillion';

const prompt: KrillionPrompt = {
  id: 'demo',
  category: 'shonen',
  prompt: 'Name a loud hero.',
  hint: 'They shout.',
  answers: [
    { name: 'Monkey D. Luffy', aliases: ['Luffy', 'Straw Hat Luffy'], points: 8 },
    { name: 'Son Goku', aliases: ['Goku', 'Kakarot'], points: 10 },
    { name: 'Naruto Uzumaki', aliases: ['Naruto'], points: 12 },
    { name: 'Boruto Uzumaki', aliases: ['Boruto'], points: 40 },
    { name: 'Izuku Midoriya', aliases: ['Deku', 'Midoriya'], points: 18 },
    { name: 'Yusuke Urameshi', aliases: ['Yusuke'], points: 55 },
    { name: 'Gon Freecss', aliases: ['Gon'], points: 36 },
  ],
};

describe('krillion fuzzy matching', () => {
  it('accepts case, punctuation, romaji-style spacing, and aliases', () => {
    expect(evaluateAnswer('  MONKEY D. LUFFY!! ', prompt.answers).answer?.points).toBe(8);
    expect(evaluateAnswer('straw-hat luffy', prompt.answers).via).toBe('exact');
    expect(evaluateAnswer('kakarot', prompt.answers).answer?.name).toBe('Son Goku');
  });

  it('accepts a one-character typo and refuses Naruto/Boruto lookalikes', () => {
    const typo = evaluateAnswer('luffi', prompt.answers);
    expect(typo.matched).toBe(true);
    expect(typo.via).toBe('typo');
    expect(typo.answer?.name).toBe('Monkey D. Luffy');

    const lookalike = evaluateAnswer('naruto', prompt.answers);
    expect(lookalike.matched).toBe(true);
    expect(lookalike.answer?.name).toBe('Naruto Uzumaki');

    const swapped = evaluateAnswer('boruto', prompt.answers);
    expect(swapped.answer?.name).toBe('Boruto Uzumaki');

    const almost = evaluateAnswer('naroto', prompt.answers);
    expect(almost.matched).toBe(true);
    expect(almost.answer?.name).toBe('Naruto Uzumaki');
  });

  it('offers did-you-mean suggestions without scoring them', () => {
    const result = evaluateAnswer('midoirya', prompt.answers);
    expect(result.matched).toBe(false);
    expect(result.suggestion).toBe('Izuku Midoriya');
    expect(result.suggestions.length).toBeGreaterThan(0);
  });

  it('matches a unique token or prefix and blocks duplicates and weaker answers', () => {
    expect(evaluateAnswer('midoriya', prompt.answers).via).toBe('exact');
    expect(evaluateAnswer('yusuk', prompt.answers).answer?.name).toBe('Yusuke Urameshi');

    const first = evaluateAnswer('Goku', prompt.answers);
    const again = evaluateAnswer('Son Goku', prompt.answers, first.answer);
    expect(again.reason).toBe('duplicate');

    const weaker = evaluateAnswer('Luffy', prompt.answers, first.answer);
    expect(weaker.reason).toBe('weaker');

    const upgrade = evaluateAnswer('Yusuke', prompt.answers, first.answer);
    expect(upgrade.matched).toBe(true);
    expect(upgrade.answer?.points).toBe(55);
  });
});

describe('krillion rarity scoring', () => {
  it('maps 1–100 points onto 10m–1,000m and caps a 7-prompt run at 7,000m', () => {
    expect(metersForPoints(1)).toBe(10);
    expect(metersForPoints(100)).toBe(MAX_PROMPT_METERS);
    expect(metersForPoints(100) * 7).toBe(MAX_RUN_METERS);
    expect(tierForPoints(8).label).toBe('Mainstream Pick');
    expect(tierForPoints(22).label).toBe('Seasonal Hit');
    expect(tierForPoints(40).label).toBe('Veteran Otaku');
    expect(tierForPoints(60).label).toBe('Sakuga Cut');
    expect(tierForPoints(75).label).toBe('Shrine Master');
    expect(tierForPoints(92).label).toBe('Celestial Peak');
  });

  it('places totals on the ocean depth zones', () => {
    expect(zoneForMeters(0).label).toBe('Sunlight Zone');
    expect(zoneForMeters(1399).label).toBe('Sunlight Zone');
    expect(zoneForMeters(1400).label).toBe('Twilight Zone');
    expect(zoneForMeters(2400).label).toBe('Midnight Zone');
    expect(zoneForMeters(3400).label).toBe('Abyssal Zone');
    expect(zoneForMeters(5200).label).toBe('Hadal Trench');
    expect(zoneForMeters(7000).id).toBe('hadal');
  });

  it('accepts Monster on a psychological prompt from the full catalog', () => {
    const anime = JSON.parse(readFileSync(new URL('../data/anime.json', import.meta.url), 'utf8')) as Anime[];
    const prompt = buildCatalogPrompts(anime).find((item) => item.id === 'seinen-psych');
    expect(prompt?.accept).toBeTypeOf('function');
    const hit = matchCatalog('monster', anime, prompt!.accept!, null);
    expect(hit.matched).toBe(true);
    expect(hit.answer?.name.toLowerCase()).toContain('monster');
    const death = matchCatalog('death note', anime, prompt!.accept!, null);
    const deep = matchCatalog('ergo proxy', anime, prompt!.accept!, null);
    expect(death.answer && deep.answer && deep.answer.meters).toBeGreaterThan(death.answer!.meters);
    expect(matchCatalog('aot', anime, () => true, null).answer?.name.toLowerCase()).toContain('titan');
    expect(matchCatalog('steins gate', anime, () => true, null).matched).toBe(true);
  });

  it('lists answers that would have climbed higher', () => {
    const rarer = rarerAnswers(prompt, 12);
    expect(rarer.every((answer) => answer.points > 12)).toBe(true);
    expect(rarer[0].name).toBe('Yusuke Urameshi');
  });

  it('picks a stable daily set spread across categories', () => {
    const prompts: KrillionPrompt[] = ['shonen', 'naruto', 'isekai', 'ghibli', 'romance', 'seinen', 'craft', 'openings'].flatMap(
      (category, categoryIndex) =>
        [0, 1].map((n) => ({
          id: `${category}-${n}`,
          category,
          prompt: `${category} ${n}`,
          hint: 'hint',
          answers: [{ name: `A${categoryIndex}${n}`, aliases: [], points: 10 }],
        })),
    );
    const first = pickDailyPrompts(prompts, '2026-12-11', 7);
    const second = pickDailyPrompts(prompts, '2026-12-11', 7);
    expect(second.map((item) => item.id)).toEqual(first.map((item) => item.id));
    expect(new Set(first.map((item) => item.category)).size).toBe(7);
    const nextDay = pickDailyPrompts(prompts, '2026-12-12', 7);
    expect(nextDay.length).toBe(7);
  });
});
