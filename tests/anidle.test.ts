import { describe, expect, it } from 'vitest';
import {
  compareAnidle,
  formatSpan,
  hintUnlock,
  initialRanges,
  initialSeasons,
  mergeKnown,
  narrowRanges,
  narrowSeasons,
} from '../src/shared/anidle';
import type { AnidleAnime, Season } from '../src/shared/types';

function anime(partial: Partial<AnidleAnime> & { id: number }): AnidleAnime {
  return {
    id: partial.id,
    titles: partial.titles ?? { romaji: `Show ${partial.id}`, english: `Show ${partial.id}`, native: null },
    aliases: [],
    format: 'TV',
    season: partial.season ?? 'SPRING',
    year: partial.year ?? 2010,
    episodes: partial.episodes ?? 12,
    score: partial.score ?? 80,
    popularity: 1000,
    favourites: 1000,
    studios: partial.studios ?? ['Bones'],
    genres: partial.genres ?? ['Action'],
    tags: partial.tags ?? ['Magic'],
    cover: null,
    banner: null,
    color: null,
    synopsis: 'A story.',
    characters: [],
    anidle: true,
  };
}

describe('anidle comparison', () => {
  const mystery = anime({
    id: 1,
    year: 2016,
    season: 'FALL',
    episodes: 24,
    score: 86,
    studios: ['MAPPA', 'WIT STUDIO'],
    genres: ['Action', 'Drama', 'Fantasy'],
    tags: ['Military', 'Survival', 'Tragedy'],
  });

  it('marks the correct anime fully exact', () => {
    const result = compareAnidle(mystery, mystery);
    expect(result.correct).toBe(true);
    expect(result.year.status).toBe('exact');
    expect(result.genres.status).toBe('exact');
    expect(result.tags.status).toBe('exact');
  });

  it('points numeric columns toward the mystery', () => {
    const guess = anime({ id: 2, year: 2012, episodes: 50, score: 90, season: 'SPRING' });
    const result = compareAnidle(mystery, guess);
    expect(result.correct).toBe(false);
    expect(result.year).toEqual({ status: 'higher', value: 2012 });
    expect(result.episodes).toEqual({ status: 'lower', value: 50 });
    expect(result.score).toEqual({ status: 'lower', value: 90 });
    expect(result.season).toEqual({ status: 'miss', value: 'SPRING' });
  });

  it('splits genres, tags, and studios into exact, partial, and miss', () => {
    const partial = compareAnidle(
      mystery,
      anime({
        id: 3,
        studios: ['MAPPA', 'Bones'],
        genres: ['Action', 'Comedy'],
        tags: ['School'],
      }),
    );
    expect(partial.studios.status).toBe('partial');
    expect(partial.studios.matched).toEqual(['MAPPA']);
    expect(partial.studios.missed).toEqual(['Bones']);
    expect(partial.genres.status).toBe('partial');
    expect(partial.tags.status).toBe('miss');

    const sameGenres = compareAnidle(
      mystery,
      anime({ id: 4, genres: ['Fantasy', 'Action', 'Drama'] }),
    );
    expect(sameGenres.genres.status).toBe('exact');
  });
});

describe('anidle range narrowing', () => {
  const pool = [
    anime({ id: 1, year: 2004, episodes: 12, score: 70, season: 'WINTER' }),
    anime({ id: 2, year: 2012, episodes: 24, score: 82, season: 'SUMMER' }),
    anime({ id: 3, year: 2019, episodes: 13, score: 90, season: 'FALL' }),
    anime({ id: 4, year: 1998, episodes: 26, score: 64, season: 'SPRING' }),
  ];
  const mystery = pool[2];

  it('starts from the pool and always keeps the mystery inside a shrinking window', () => {
    let ranges = initialRanges(pool);
    expect(formatSpan(ranges.year)).toBe('1998–2019');
    expect(ranges.score[0]).toBeLessThanOrEqual(mystery.score);
    expect(ranges.score[1]).toBeGreaterThanOrEqual(mystery.score);

    for (const guess of [pool[0], pool[1], pool[3]]) {
      const before = ranges.year[1] - ranges.year[0];
      const comparison = compareAnidle(mystery, guess);
      ranges = narrowRanges(ranges, guess, comparison);
      expect(ranges.year[0]).toBeLessThanOrEqual(mystery.year);
      expect(ranges.year[1]).toBeGreaterThanOrEqual(mystery.year);
      expect(ranges.episodes[0]).toBeLessThanOrEqual(mystery.episodes);
      expect(ranges.episodes[1]).toBeGreaterThanOrEqual(mystery.episodes);
      expect(ranges.score[0]).toBeLessThanOrEqual(mystery.score);
      expect(ranges.score[1]).toBeGreaterThanOrEqual(mystery.score);
      expect(ranges.year[1] - ranges.year[0]).toBeLessThanOrEqual(before);
    }
  });

  it('collapses a column on an exact value and formats the live window', () => {
    let ranges = initialRanges(pool);
    const higher = compareAnidle(mystery, pool[1]);
    ranges = narrowRanges(ranges, pool[1], higher);
    expect(ranges.year[0]).toBe(2013);
    const exactYear = compareAnidle(mystery, anime({ id: 9, year: 2019, episodes: 100, score: 50 }));
    ranges = narrowRanges(ranges, anime({ id: 9, year: 2019, episodes: 100, score: 50 }), exactYear);
    expect(formatSpan(ranges.year)).toBe('2019');
    expect(formatSpan(ranges.score)).toBe('83–90');
  });

  it('eliminates missed seasons and locks an exact season', () => {
    let seasons: Season[] = initialSeasons(pool);
    expect(seasons).toEqual(['WINTER', 'SPRING', 'SUMMER', 'FALL']);
    const miss = compareAnidle(mystery, pool[0]);
    seasons = narrowSeasons(seasons, pool[0].season, miss.season.status);
    expect(seasons).not.toContain('WINTER');
    const hit = compareAnidle(mystery, mystery);
    seasons = narrowSeasons(seasons, mystery.season, hit.season.status);
    expect(seasons).toEqual(['FALL']);
  });

  it('remembers confirmed studios, genres, and tags from partial hits', () => {
    const comparison = compareAnidle(
      anime({ id: 1, studios: ['MAPPA', 'WIT STUDIO'], genres: ['Action', 'Drama'], tags: ['Military'] }),
      anime({ id: 2, studios: ['MAPPA'], genres: ['Action', 'Comedy'], tags: ['School'] }),
    );
    expect(mergeKnown([], comparison.studios)).toEqual(['MAPPA']);
    expect(mergeKnown(['Action'], comparison.genres)).toEqual(['Action']);
    expect(mergeKnown(['Military'], comparison.tags)).toEqual(['Military']);
  });
});

describe('anidle hint schedule', () => {
  it('opens easy hints within a handful of guesses and holds hard hints until guess 12', () => {
    expect(hintUnlock('easy', 2).tagCount).toBe(0);
    expect(hintUnlock('easy', 3)).toMatchObject({ tagCount: 3, synopsis: false, cover: false });
    expect(hintUnlock('easy', 4).synopsis).toBe(true);
    expect(hintUnlock('easy', 5).cover).toBe(true);

    expect(hintUnlock('hard', 11)).toMatchObject({ tagCount: 0, synopsis: false, cover: false });
    expect(hintUnlock('hard', 12).tagCount).toBe(1);
    expect(hintUnlock('hard', 16).tagCount).toBe(2);
    expect(hintUnlock('hard', 18).synopsis).toBe(true);
    expect(hintUnlock('hard', 20).cover).toBe(true);

    expect(hintUnlock('daily', 4).tagCount).toBe(0);
    expect(hintUnlock('daily', 5).tagCount).toBe(2);
    expect(hintUnlock('daily', 9).cover).toBe(true);
  });
});
