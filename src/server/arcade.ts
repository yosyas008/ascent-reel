import { randomUUID } from 'node:crypto';
import type { AnidleState, AnswerCard, ClassicState, KrillionState } from '../shared/api';
import {
  buildRow,
  compareAnidle,
  emptyKnown,
  initialRanges,
  initialSeasons,
  materializeHints,
  mergeKnown,
  narrowRanges,
  narrowSeasons,
} from '../shared/anidle';
import { CLASSIC_GUESS_LIMIT, classicHints, revealStep, sceneStill, type ClassicMode, type ClassicVariant } from '../shared/classic';
import { pickDailyPrompts, pickFromPool, pickRandomPrompts } from '../shared/daily';
import { categoryLabel, rarerAnswers, zoneForMeters, type ScoredAnswer } from '../shared/krillion';
import { resolveKrillionGuess } from './krillionResolve';
import { rankSearch } from '../shared/search';
import { displayTitle, utcDate } from '../shared/text';
import type { AnidleAnime, AnidleMode, Anime, Character, KnownFacets, KrillionPrompt, Ranges, Season } from '../shared/types';
import { animeFields, characterFields, type Dataset } from './dataset';
import { resolveTheme, themeUrl } from './themes';

export class GameError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

interface AnidleSession {
  kind: 'anidle';
  id: string;
  mode: AnidleMode;
  anime: AnidleAnime;
  pool: AnidleAnime[];
  rows: AnidleState['rows'];
  ranges: Ranges;
  seasonsLeft: Season[];
  known: KnownFacets;
  solved: boolean;
  gaveUp: boolean;
  createdAt: number;
}

interface ClassicSession {
  kind: 'classic';
  id: string;
  mode: ClassicMode;
  variant: ClassicVariant;
  anime: Anime;
  character: Character | null;
  frameUrls: string[];
  audioUrl: string | null;
  focusX: number;
  focusY: number;
  wrong: number;
  solved: boolean;
  failed: boolean;
  tries: string[];
  note: string | null;
  createdAt: number;
}

interface KrillionSession {
  kind: 'krillion';
  id: string;
  mode: KrillionState['mode'];
  category: string;
  untimed: boolean;
  prompts: KrillionPrompt[];
  index: number;
  best: ScoredAnswer | null;
  totalMeters: number;
  deadline: number | null;
  last: KrillionState['last'];
  tick: number;
  results: KrillionState['results'];
  over: boolean;
  createdAt: number;
}

type Session = AnidleSession | ClassicSession | KrillionSession;

function answerCard(anime: Anime, character?: Character | null): AnswerCard {
  return {
    id: anime.id,
    title: displayTitle(anime.titles),
    romaji: anime.titles.romaji,
    format: anime.format,
    year: anime.year,
    season: anime.season,
    episodes: anime.episodes,
    score: anime.score,
    studios: anime.studios,
    genres: anime.genres,
    tags: anime.tags,
    synopsis: anime.synopsis,
    cover: anime.cover,
    characterName: character?.name ?? null,
    characterRole: character?.role ?? null,
  };
}

function blurb(mode: AnidleMode): string {
  if (mode === 'easy') return 'Popular titles. Tags, a synopsis line, and a blurred cover arrive within five guesses.';
  if (mode === 'hard') return 'A deeper catalog. The first hint stays locked until guess 12.';
  return 'One shared mystery for the UTC day. Hints open slowly.';
}

function poolFor(data: Dataset, mode: AnidleMode): AnidleAnime[] {
  if (mode === 'easy') return data.easy;
  if (mode === 'hard') return data.hard;
  return data.daily.length ? data.daily : data.easy;
}

function slicePool<T>(items: T[], variant: ClassicVariant): T[] {
  if (!items.length) return items;
  if (variant === 'easy') return items.slice(0, Math.min(120, items.length));
  if (variant === 'daily') return items.slice(0, Math.min(200, items.length));
  const hard = items.slice(Math.min(100, Math.max(0, items.length - 80)));
  return hard.length ? hard : items;
}

function framesFor(anime: Anime, character?: Character | null): string[] {
  return sceneStill({
    banner: anime.banner,
    cover: anime.cover,
    portraits: [character?.image ?? null, ...anime.characters.map((item) => item.image)],
  });
}

function mediaKindOf(url: string | null): 'audio' | 'video' | null {
  if (!url) return null;
  return /\.webm(\?|$)/i.test(url) ? 'video' : 'audio';
}

export function createArcade(data: Dataset) {
  const sessions = new Map<string, Session>();

  function remember(session: Session): void {
    if (sessions.size > 4000) {
      const oldest = [...sessions.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
      if (oldest) sessions.delete(oldest.id);
    }
    sessions.set(session.id, session);
  }

  function anidleState(session: AnidleSession): AnidleState {
    return {
      sessionId: session.id,
      mode: session.mode,
      solved: session.solved,
      gaveUp: session.gaveUp,
      guesses: session.rows.length,
      ranges: session.ranges,
      seasonsLeft: session.seasonsLeft,
      known: session.known,
      hints: materializeHints(session.mode, session.rows.length, session.anime),
      rows: session.rows,
      answer: session.solved || session.gaveUp ? answerCard(session.anime) : null,
      blurb: blurb(session.mode),
    };
  }

  function classicState(session: ClassicSession): ClassicState {
    const step = revealStep(session.mode, session.variant, session.wrong);
    const flags = classicHints(session.mode, session.variant, session.wrong);
    const open = session.solved || session.failed;
    return {
      sessionId: session.id,
      mode: session.mode,
      variant: session.variant,
      solved: session.solved,
      failed: session.failed,
      guesses: session.tries.length,
      limit: CLASSIC_GUESS_LIMIT,
      blur: open ? 0 : step.blur,
      zoom: open ? 1 : step.zoom,
      frames: open
        ? Math.max(1, session.frameUrls.length)
        : Math.min(Math.max(1, session.frameUrls.length), step.frames || (session.mode === 'character' ? 1 : 0)),
      clipSeconds: open ? 30 : step.clipSeconds,
      focusX: session.focusX,
      focusY: session.focusY,
      hasAudio: Boolean(session.audioUrl),
      mediaKind: mediaKindOf(session.audioUrl),
      hints: {
        year: flags.year && session.anime.year ? String(session.anime.year) : null,
        studio: flags.studio ? session.anime.studios[0] ?? null : null,
        role: flags.role ? session.character?.role ?? null : null,
        trait: flags.trait ? session.anime.genres.slice(0, 2).join(' · ') || null : null,
        series: flags.series ? displayTitle(session.anime.titles) : null,
      },
      note: session.note,
      answer: open ? answerCard(session.anime, session.character) : null,
      tries: session.tries,
    };
  }

  function krillionView(session: KrillionSession): KrillionState {
    const current = session.over ? null : session.prompts[session.index] ?? null;
    return {
      sessionId: session.id,
      mode: session.mode,
      category: session.category,
      untimed: session.untimed,
      index: Math.min(session.index, session.prompts.length),
      total: session.prompts.length,
      over: session.over,
      prompt: current
        ? {
            id: current.id,
            category: current.category,
            categoryLabel: categoryLabel(current.category),
            prompt: current.prompt,
            hint: current.hint,
          }
        : null,
      deadline: session.over ? null : session.deadline,
      totalMeters: session.totalMeters,
      zone: zoneForMeters(session.totalMeters),
      best: session.best,
      last: session.last,
      tick: session.tick,
      results: session.results,
    };
  }

  function requireAnidle(id: string): AnidleSession {
    const session = sessions.get(id);
    if (!session || session.kind !== 'anidle') throw new GameError('That Anidle run expired. Start another.');
    return session;
  }

  function requireClassic(id: string): ClassicSession {
    const session = sessions.get(id);
    if (!session || session.kind !== 'classic') throw new GameError('That round expired. Start another.');
    return session;
  }

  function requireKrillion(id: string): KrillionSession {
    const session = sessions.get(id);
    if (!session || session.kind !== 'krillion') throw new GameError('That ascent expired. Start another.');
    return session;
  }

  return {
    data,
    search(query: string, kind: 'anime' | 'character' | 'anidle', limit = 8) {
      const cap = Math.min(12, Math.max(1, limit));
      if (kind === 'character') {
        const entries = data.characters.map((ref) => ({
          ref,
          fields: characterFields(ref),
          popularity: ref.anime.favourites,
        }));
        return rankSearch(entries, query, cap).map(({ ref }) => ({
          id: String(ref.character.id),
          title: ref.character.name,
          subtitle: `${ref.character.role === 'MAIN' ? 'Lead' : 'Support'} · ${displayTitle(ref.anime.titles)}`,
          image: ref.character.image,
          kind: 'character' as const,
        }));
      }
      const source = kind === 'anidle' ? data.easy.concat(data.hard) : data.anime;
      const unique = new Map<number, AnidleAnime | Anime>();
      for (const anime of source) unique.set(anime.id, anime);
      const entries = [...unique.values()].map((anime) => ({
        anime,
        fields: animeFields(anime),
        popularity: anime.favourites,
      }));
      return rankSearch(entries, query, cap).map(({ anime }) => ({
        id: String(anime.id),
        title: displayTitle(anime.titles),
        subtitle: [anime.year, anime.format, anime.titles.romaji !== displayTitle(anime.titles) ? anime.titles.romaji : null]
          .filter(Boolean)
          .join(' · '),
        image: anime.cover,
        kind: 'anime' as const,
      }));
    },

    startAnidle(mode: AnidleMode, date = utcDate()): AnidleState {
      const pool = poolFor(data, mode);
      if (!pool.length) throw new GameError('The anime catalog is empty.', 500);
      const anime = mode === 'daily' ? pickFromPool(pool, `anidle:${date}`) : pool[Math.floor(Math.random() * pool.length)];
      const session: AnidleSession = {
        kind: 'anidle',
        id: randomUUID(),
        mode,
        anime,
        pool,
        rows: [],
        ranges: initialRanges(pool),
        seasonsLeft: initialSeasons(pool),
        known: emptyKnown(),
        solved: false,
        gaveUp: false,
        createdAt: Date.now(),
      };
      remember(session);
      return anidleState(session);
    },

    guessAnidle(sessionId: string, animeId: number): AnidleState {
      const session = requireAnidle(sessionId);
      if (session.solved || session.gaveUp) return anidleState(session);
      const guess = data.byId.get(animeId);
      if (!guess || !isPlayable(guess)) throw new GameError('Pick a title from the list.');
      if (session.rows.some((row) => row.id === animeId)) throw new GameError('You already tried that title.');
      const comparison = compareAnidle(session.anime, guess);
      session.rows.push(buildRow(guess, comparison));
      session.ranges = narrowRanges(session.ranges, guess, comparison);
      session.seasonsLeft = narrowSeasons(session.seasonsLeft, guess.season, comparison.season.status);
      session.known = {
        studios: mergeKnown(session.known.studios, comparison.studios),
        genres: mergeKnown(session.known.genres, comparison.genres),
        tags: mergeKnown(session.known.tags, comparison.tags),
      };
      session.solved = comparison.correct;
      return anidleState(session);
    },

    giveUpAnidle(sessionId: string): AnidleState {
      const session = requireAnidle(sessionId);
      if (!session.solved) session.gaveUp = true;
      return anidleState(session);
    },

    async startClassic(mode: ClassicMode, variant: ClassicVariant, date = utcDate()): Promise<ClassicState> {
      const session = await buildClassic(data, mode, variant, date);
      remember(session);
      return classicState(session);
    },

    guessClassic(sessionId: string, pick: { animeId?: number; characterId?: number; skip?: boolean; giveUp?: boolean }): ClassicState {
      const session = requireClassic(sessionId);
      if (session.solved || session.failed) return classicState(session);
      if (pick.giveUp) {
        session.failed = true;
        session.note = null;
        return classicState(session);
      }
      if (pick.skip) {
        session.wrong += 1;
        session.tries.push(`Skipped ${session.wrong}`);
        session.note = null;
        if (session.wrong >= CLASSIC_GUESS_LIMIT) session.failed = true;
        return classicState(session);
      }
      if (session.mode === 'character' && pick.characterId && !pick.animeId) {
        const ref = data.characters.find((item) => item.character.id === pick.characterId);
        if (!ref) throw new GameError('Pick a title from the list.');
        pick = { ...pick, animeId: ref.anime.id };
      }
      const guess = data.byId.get(Number(pick.animeId));
      if (!guess) throw new GameError('Pick a title from the list.');
      const label = displayTitle(guess.titles);
      if (session.tries.includes(label)) throw new GameError('You already tried that title.');
      session.tries.push(label);
      if (guess.id === session.anime.id) {
        session.solved = true;
        session.note = null;
      } else {
        session.wrong += 1;
        session.note = null;
        if (session.wrong >= CLASSIC_GUESS_LIMIT) session.failed = true;
      }
      return classicState(session);
    },

    startKrillion(input: { mode: KrillionState['mode']; category?: string; untimed?: boolean; date?: string }): KrillionState {
      const date = input.date || utcDate();
      const category = input.category || 'mixed';
      let prompts: KrillionPrompt[] = [];
      if (input.mode === 'daily') prompts = pickDailyPrompts(data.prompts, date, 7);
      else if (input.mode === 'category') {
        if (!data.categories.some((item) => item.id === category)) throw new GameError('Unknown category.');
        prompts = pickRandomPrompts(data.prompts, 7, Math.random, category);
      } else prompts = pickRandomPrompts(data.prompts, 7);
      if (!prompts.length) throw new GameError('No prompts in that category.', 500);
      const session: KrillionSession = {
        kind: 'krillion',
        id: randomUUID(),
        mode: input.mode,
        category,
        untimed: Boolean(input.untimed),
        prompts,
        index: 0,
        best: null,
        totalMeters: 0,
        deadline: input.untimed ? null : Date.now() + 25_000,
        last: null,
        tick: 0,
        results: [],
        over: false,
        createdAt: Date.now(),
      };
      remember(session);
      return krillionView(session);
    },

    async submitKrillion(sessionId: string, text: string): Promise<KrillionState> {
      const session = requireKrillion(sessionId);
      if (session.over) return krillionView(session);
      if (!session.untimed && session.deadline && Date.now() > session.deadline + 1500) return finishPrompt(session);
      const prompt = session.prompts[session.index];
      const result = await resolveKrillionGuess(text, prompt.answers, prompt.accept, data.krillion, session.best);
      session.tick += 1;
      session.last = {
        matched: result.matched,
        reason: result.reason,
        suggestion: result.suggestion,
        suggestions: result.suggestions,
        answer: result.answer,
      };
      if (result.matched && result.answer && (!session.best || result.answer.points > session.best.points)) {
        if (session.best) session.totalMeters -= session.best.meters;
        session.best = result.answer;
        session.totalMeters += result.answer.meters;
      }
      return krillionView(session);
    },

    lockKrillion(sessionId: string): KrillionState {
      const session = requireKrillion(sessionId);
      if (session.over) return krillionView(session);
      return finishPrompt(session);
    },

    sessionMedia(sessionId: string): { cover: string | null; frames: string[]; audio: string | null; coverOpen: boolean } | null {
      const session = sessions.get(sessionId);
      if (!session) return null;
      if (session.kind === 'anidle') {
        const hints = materializeHints(session.mode, session.rows.length, session.anime);
        return {
          cover: session.anime.cover,
          frames: [],
          audio: null,
          coverOpen: hints.showCover || session.solved || session.gaveUp,
        };
      }
      if (session.kind === 'classic') {
        return { cover: session.anime.cover, frames: session.frameUrls, audio: session.audioUrl, coverOpen: true };
      }
      return null;
    },

    debug(sessionId: string): Record<string, unknown> | null {
      const session = sessions.get(sessionId);
      if (!session) return null;
      if (session.kind === 'anidle') {
        return { label: displayTitle(session.anime.titles), animeId: session.anime.id };
      }
      if (session.kind === 'classic') {
        return {
          label: displayTitle(session.anime.titles),
          animeId: session.anime.id,
          characterId: session.character?.id ?? null,
          character: session.character?.name ?? null,
        };
      }
      const prompt = session.prompts[session.index];
      return {
        label: prompt?.prompt ?? null,
        answers: prompt?.answers ?? session.prompts[session.prompts.length - 1]?.answers ?? [],
      };
    },
  };
}

function finishPrompt(session: Extract<Session, { kind: 'krillion' }>): KrillionState {
  const prompt = session.prompts[session.index];
  const points = session.best?.points ?? 0;
  session.results.push({
    prompt: prompt.prompt,
    categoryLabel: categoryLabel(prompt.category),
    name: session.best?.name ?? null,
    points,
    meters: session.best?.meters ?? 0,
    tierLabel: session.best?.tierLabel ?? null,
    rarer: rarerAnswers(prompt, points, 3),
  });
  session.best = null;
  session.last = null;
  session.tick += 1;
  session.index += 1;
  if (session.index >= session.prompts.length) {
    session.over = true;
    session.deadline = null;
  } else {
    session.deadline = session.untimed ? null : Date.now() + 25_000;
  }
  return {
    sessionId: session.id,
    mode: session.mode,
    category: session.category,
    untimed: session.untimed,
    index: Math.min(session.index, session.prompts.length),
    total: session.prompts.length,
    over: session.over,
    prompt: session.over
      ? null
      : {
          id: session.prompts[session.index].id,
          category: session.prompts[session.index].category,
          categoryLabel: categoryLabel(session.prompts[session.index].category),
          prompt: session.prompts[session.index].prompt,
          hint: session.prompts[session.index].hint,
        },
    deadline: session.deadline,
    totalMeters: session.totalMeters,
    zone: zoneForMeters(session.totalMeters),
    best: null,
    last: null,
    tick: session.tick,
    results: session.results,
  };
}

function isPlayable(anime: Anime): anime is AnidleAnime {
  return Boolean(anime.anidle && anime.season && anime.year && anime.episodes && anime.score);
}

async function buildClassic(data: Dataset, mode: ClassicMode, variant: ClassicVariant, date: string): Promise<ClassicSession> {
  if (mode === 'character') {
    const pool = slicePool(
      data.characters.filter((ref) => ref.character.role === 'MAIN'),
      variant,
    );
    const source = pool.length ? pool : data.characters;
    if (!source.length) throw new GameError('No character portraits in the catalog.', 500);
    const ref = variant === 'daily' ? pickFromPool(source, `character:${date}`) : source[Math.floor(Math.random() * source.length)];
    return {
      kind: 'classic',
      id: randomUUID(),
      mode,
      variant,
      anime: ref.anime,
      character: ref.character,
      frameUrls: (() => {
        const portraits = ref.anime.characters.map((item) => item.image).filter((url): url is string => Boolean(url)).slice(0, 4);
        return portraits.length ? portraits : [ref.anime.cover].filter((url): url is string => Boolean(url));
      })(),
      audioUrl: null,
      focusX: 50,
      focusY: 18,
      wrong: 0,
      solved: false,
      failed: false,
      tries: [],
      note: null,
      createdAt: Date.now(),
    };
  }

  const visual = slicePool(data.screens, variant);
  if (mode === 'screenshot') {
    const pool = visual.length ? visual : data.screens;
    const anime = variant === 'daily' ? pickFromPool(pool, `screenshot:${date}`) : pool[Math.floor(Math.random() * pool.length)];
    const character = anime.characters.find((item) => item.image) ?? null;
    const frames = framesFor(anime, character);
    const coverOnly = frames.length === 1 && frames[0] === anime.cover;
    return baseClassic(mode, variant, anime, null, frames, null, coverOnly);
  }

  const kind = mode === 'opening' ? 'opening' : 'ending';
  const ranked = slicePool(data.anime, variant);
  const ordered =
    variant === 'daily'
      ? [pickFromPool(ranked, `${kind}:${date}`), ...ranked.filter((item) => item.id !== pickFromPool(ranked, `${kind}:${date}`).id)]
      : [...ranked].sort(() => Math.random() - 0.5);
  for (const anime of ordered.slice(0, 10)) {
    const cached = themeUrl(anime.id, kind);
    const audioUrl = cached || (await resolveTheme(anime, kind));
    if (!audioUrl) continue;
    return baseClassic(mode, variant, anime, null, framesFor(anime), audioUrl);
  }
  throw new GameError('No theme audio is reachable right now. Try again in a moment, or play another mode.', 503);
}

function baseClassic(
  mode: ClassicMode,
  variant: ClassicVariant,
  anime: Anime,
  character: Character | null,
  frameUrls: string[],
  audioUrl: string | null,
  coverOnly = false,
): ClassicSession {
  return {
    kind: 'classic',
    id: randomUUID(),
    mode,
    variant,
    anime,
    character,
    frameUrls,
    audioUrl,
    // Banners carry logos toward the left edge. Covers print the title along the bottom.
    focusX: coverOnly ? 50 : 48 + Math.random() * 12,
    focusY: coverOnly ? 22 : 40 + Math.random() * 16,
    wrong: 0,
    solved: false,
    failed: false,
    tries: [],
    note: null,
    createdAt: Date.now(),
  };
}

export type Arcade = ReturnType<typeof createArcade>;
