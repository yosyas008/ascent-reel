import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  buildRow,
  compareAnidle,
  initialRanges,
  initialSeasons,
  materializeHints,
  mergeKnown,
  narrowRanges,
  narrowSeasons,
} from '../shared/anidle';
import { CLASSIC_GUESS_LIMIT, classicHints, revealStep, sceneStill } from '../shared/classic';
import { pickRandomPrompts } from '../shared/daily';
import { tierForPoints } from '../shared/krillion';
import { resolveKrillionGuess } from './krillionResolve';
import {
  RoomBook,
  type Presentation,
  type ProgressInput,
  type RoomSettings,
  type RoundInit,
  type Secret,
} from '../shared/multiplayer';
import { displayTitle } from '../shared/text';
import type { AnidleAnime, AnidleMode, Anime, GameMode } from '../shared/types';
import type { Arcade } from './arcade';
import { resolveTheme, themeUrl } from './themes';

interface Client {
  socket: WebSocket;
  code: string;
  playerId: string;
}

const used = new Map<string, Set<string>>();

function asAnidle(anime: Anime | undefined): AnidleAnime | null {
  if (!anime?.anidle || !anime.season || !anime.year || !anime.episodes || !anime.score) return null;
  return anime as AnidleAnime;
}

function focus(): { x: number; y: number } {
  return { x: 18 + Math.random() * 64, y: 18 + Math.random() * 64 };
}

export function attachSocket(server: Server, arcade: Arcade): RoomBook {
  const book = new RoomBook();
  const rooms = new Map<string, Set<Client>>();
  const wss = new WebSocketServer({ server, path: '/ws' });

  function send(socket: WebSocket, payload: unknown): void {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(payload));
  }

  function broadcast(code: string): void {
    const group = rooms.get(code);
    if (!group) return;
    for (const client of group) {
      try {
        send(client.socket, { type: 'state', state: book.project(code, client.playerId) });
      } catch {
        /* player vanished */
      }
    }
  }

  function track(code: string, playerId: string, socket: WebSocket): void {
    const group = rooms.get(code) ?? new Set<Client>();
    for (const client of group) {
      if (client.playerId === playerId) group.delete(client);
    }
    group.add({ socket, code, playerId });
    rooms.set(code, group);
  }

  async function begin(settings: RoomSettings, code: string): Promise<RoundInit> {
    const seen = used.get(code) ?? new Set<string>();
    used.set(code, seen);
    const now = Date.now();
    const spot = focus();
    if (settings.mode === 'anidle-easy' || settings.mode === 'anidle-hard') {
      const pool = settings.mode === 'anidle-easy' ? arcade.data.easy : arcade.data.hard;
      const open = pool.filter((anime) => !seen.has(`anime:${anime.id}`));
      const source = open.length ? open : pool;
      const anime = source[Math.floor(Math.random() * source.length)];
      seen.add(`anime:${anime.id}`);
      return {
        secret: secretFromAnime(anime, 'Deduce the mystery anime.'),
        presentation: { prompt: 'Deduce the mystery anime.', hint: null, media: 'none', focusX: 50, focusY: 50, category: null },
        ranges: initialRanges(pool),
        seasonsLeft: initialSeasons(pool),
        view: { blur: 0, zoom: 1, frames: 0, clipSeconds: 0, extraHints: [] },
        now,
      };
    }
    if (settings.mode === 'krillion') {
      const prompts = pickRandomPrompts(arcade.data.prompts, 1, Math.random, settings.category);
      const prompt = prompts.find((item) => !seen.has(`prompt:${item.id}`)) ?? prompts[0];
      if (!prompt) throw new Error('No Krillion prompts are loaded.');
      seen.add(`prompt:${prompt.id}`);
      const secret: Secret = {
        label: prompt.prompt,
        sublabel: prompt.category,
        promptId: prompt.id,
        answers: prompt.answers,
        accept: prompt.accept,
        frameUrls: [],
        audioUrl: null,
        year: null,
        studio: null,
        role: null,
        trait: null,
        series: null,
        tags: [],
        synopsis: '',
        coverUrl: null,
      };
      return {
        secret,
        presentation: {
          prompt: prompt.prompt,
          hint: prompt.hint,
          media: 'none',
          focusX: 50,
          focusY: 50,
          category: prompt.category,
        },
        ranges: null,
        seasonsLeft: [],
        view: { blur: 0, zoom: 1, frames: 0, clipSeconds: 0, extraHints: [] },
        now,
      };
    }
    const classic = await pickClassic(settings.mode, seen, spot);
    return { ...classic, now };
  }

  async function pickClassic(mode: GameMode, seen: Set<string>, spot: { x: number; y: number }): Promise<Omit<RoundInit, 'now'>> {
    if (mode === 'character') {
      const pool = arcade.data.characters.filter((ref) => ref.character.role === 'MAIN' && ref.character.image);
      const open = pool.filter((ref) => !seen.has(`char:${ref.character.id}`));
      const ref = (open.length ? open : pool)[Math.floor(Math.random() * Math.max(1, (open.length ? open : pool).length))];
      if (!ref?.character.image) throw new Error('No character portraits are loaded.');
      seen.add(`char:${ref.character.id}`);
      const secret = secretFromAnime(ref.anime, ref.character.name);
      secret.characterId = ref.character.id;
      secret.label = ref.character.name;
      secret.sublabel = displayTitle(ref.anime.titles);
      secret.role = ref.character.role;
      secret.series = displayTitle(ref.anime.titles);
      secret.trait = ref.anime.genres.slice(0, 2).join(' · ');
      secret.label = displayTitle(ref.anime.titles);
      secret.sublabel = ref.anime.genres.slice(0, 2).join(' · ');
      secret.frameUrls = ref.anime.characters.map((item) => item.image).filter((url): url is string => Boolean(url)).slice(0, 4);
      return {
        secret,
        presentation: {
          prompt: 'Which anime is this cast from?',
          hint: null,
          media: 'portrait',
          focusX: spot.x,
          focusY: spot.y,
          category: null,
        },
        ranges: null,
        seasonsLeft: [],
        view: { blur: 0, zoom: 1, frames: 1, clipSeconds: 0, extraHints: [] },
      };
    }
    const audioMode = mode === 'opening' || mode === 'ending';
    const pool = [...arcade.data.screens].sort(() => Math.random() - 0.5);
    for (const anime of pool.slice(0, audioMode ? 10 : 40)) {
      if (seen.has(`${mode}:${anime.id}`)) continue;
      let audioUrl: string | null = null;
      if (audioMode) {
        const kind = mode === 'opening' ? 'opening' : 'ending';
        audioUrl = themeUrl(anime.id, kind) || (await resolveTheme(anime, kind));
        if (!audioUrl) continue;
      }
      seen.add(`${mode}:${anime.id}`);
      const character = anime.characters.find((item) => item.image) ?? null;
      const secret = secretFromAnime(anime, displayTitle(anime.titles));
      secret.audioUrl = audioUrl;
      secret.frameUrls = sceneStill({
        banner: anime.banner,
        cover: anime.cover,
        portraits: [character?.image ?? null],
      });
      const presentation: Presentation = {
        prompt: audioMode ? `Which anime is this ${mode === 'opening' ? 'opening' : 'ending'}?` : 'Which anime is this frame from?',
        hint: null,
        media: audioMode ? (audioUrl && /\.webm(\?|$)/i.test(audioUrl) ? 'video' : 'audio') : 'frames',
        focusX: spot.x,
        focusY: spot.y,
        category: null,
      };
      const step = revealStep(mode === 'opening' ? 'opening' : mode === 'ending' ? 'ending' : 'screenshot', 'daily', 0);
      return {
        secret,
        presentation,
        ranges: null,
        seasonsLeft: [],
        view: { blur: step.blur, zoom: step.zoom, frames: audioMode ? 0 : 1, clipSeconds: step.clipSeconds, extraHints: [] },
      };
    }
    throw new Error(audioMode ? 'No theme audio is reachable right now.' : 'No frames are loaded.');
  }

  wss.on('connection', (socket) => {
    let code: string | null = null;
    let playerId: string | null = null;

    socket.on('message', (raw) => {
      void (async () => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(raw)) as Record<string, unknown>;
        } catch {
          send(socket, { type: 'error', message: 'Bad message' });
          return;
        }
        try {
          const type = String(message.type || '');
          if (type === 'create') {
            const created = book.create(String(message.name || ''));
            code = created.state.code;
            playerId = created.playerId;
            track(code, playerId, socket);
            send(socket, { type: 'state', state: created.state });
            return;
          }
          if (type === 'rejoin') {
            const roomCode = String(message.code || '').toUpperCase();
            const rejoined = book.reconnect(roomCode, String(message.playerId || ''));
            if ('error' in rejoined) {
              send(socket, { type: 'error', message: rejoined.error });
              return;
            }
            code = roomCode;
            playerId = String(message.playerId || '');
            track(code, playerId, socket);
            broadcast(code);
            return;
          }
          if (type === 'join') {
            const roomCode = String(message.code || '').toUpperCase();
            const joined = book.join(roomCode, String(message.name || ''));
            if ('error' in joined) {
              send(socket, { type: 'error', message: joined.error });
              return;
            }
            code = roomCode;
            playerId = joined.playerId;
            track(code, playerId, socket);
            broadcast(code);
            return;
          }
          if (!code || !playerId) {
            send(socket, { type: 'error', message: 'Join a room first' });
            return;
          }
          if (type === 'settings') {
            const result = book.updateSettings(code, playerId, (message.settings || {}) as RoomSettings);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          if (type === 'start') {
            const settings = book.project(code, playerId).settings;
            const init = await begin(settings, code);
            const result = book.start(code, playerId, init);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          if (type === 'guess') {
            const progress = await judge(arcade, book, code, playerId, message);
            const result = book.applyProgress(code, playerId, progress);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          if (type === 'lock') {
            const result = book.lock(code, playerId);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          if (type === 'end') {
            const result = book.endRound(code, playerId);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          if (type === 'next') {
            const phase = book.project(code, playerId).phase;
            const settings = book.project(code, playerId).settings;
            const init = phase === 'reveal' && book.project(code, playerId).roundIndex + 1 < settings.rounds ? await begin(settings, code) : null;
            const result = book.next(code, playerId, init);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          if (type === 'rematch') {
            used.delete(code);
            const result = book.rematch(code, playerId);
            if ('error' in result) send(socket, { type: 'error', message: result.error });
            else broadcast(code);
            return;
          }
          send(socket, { type: 'error', message: 'Unknown action' });
        } catch (error) {
          send(socket, { type: 'error', message: error instanceof Error ? error.message : 'Room error' });
        }
      })();
    });

    socket.on('close', () => {
      if (code && playerId) {
        book.disconnect(code, playerId);
        const group = rooms.get(code);
        if (group) {
          for (const client of group) {
            if (client.socket === socket) group.delete(client);
          }
        }
        broadcast(code);
      }
    });
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const code of book.roomCodes()) {
      if (book.expire(code, now)) broadcast(code);
    }
    book.prune(now);
  }, 500);
  timer.unref?.();

  return book;
}

function secretFromAnime(anime: Anime, label: string): Secret {
  return {
    label,
    sublabel: [anime.year, anime.studios[0]].filter(Boolean).join(' · '),
    animeId: anime.id,
    frameUrls: [anime.banner, anime.cover].filter((url): url is string => Boolean(url)),
    audioUrl: null,
    year: anime.year,
    studio: anime.studios[0] ?? null,
    role: null,
    trait: anime.genres.slice(0, 2).join(' · ') || null,
    series: displayTitle(anime.titles),
    tags: anime.tags,
    synopsis: anime.synopsis,
    coverUrl: anime.cover,
  };
}

async function judge(arcade: Arcade, book: RoomBook, code: string, playerId: string, message: Record<string, unknown>): Promise<ProgressInput> {
  const state = book.project(code, playerId);
  const secret = book.secretOf(code);
  if (!secret) throw new Error('The round has not started');
  const now = Date.now();
  if (state.settings.mode === 'krillion') {
    const text = String(message.text || '').slice(0, 80);
    if (!text.trim()) throw new Error('Type an answer.');
    const already = state.you.krillionName
      ? {
          name: state.you.krillionName,
          points: state.you.krillionPoints,
          meters: state.you.krillionMeters,
          tier: tierForPoints(state.you.krillionPoints).id,
          tierLabel: tierForPoints(state.you.krillionPoints).label,
        }
      : null;
    const result = await resolveKrillionGuess(text, secret.answers ?? [], secret.accept, arcade.data.krillion, already);
    if (result.reason === 'duplicate') return { label: result.answer?.name || text, correct: false, duplicate: true, now };
    if (result.reason === 'weaker') return { label: text, correct: false, weaker: true, meters: result.answer?.meters, now };
    if (result.matched && result.answer) {
      return {
        label: result.answer.name,
        correct: false,
        meters: result.answer.meters,
        points: result.answer.points,
        now,
      };
    }
    return {
      label: text,
      correct: false,
      miss: true,
      suggestion: result.suggestion ?? null,
      suggestions: result.suggestions,
      now,
    };
  }

  const mode = state.settings.mode;
  if (message.skip && (mode === 'screenshot' || mode === 'character' || mode === 'opening' || mode === 'ending')) {
    const classicMode = mode === 'opening' || mode === 'ending' ? mode : mode === 'character' ? 'character' : 'screenshot';
    const wrongAfter = state.you.tries.length + 1;
    const step = revealStep(classicMode, 'daily', wrongAfter);
    const flags = classicHints(classicMode, 'daily', wrongAfter);
    return {
      label: `Skipped ${wrongAfter}`,
      correct: false,
      miss: true,
      exhausted: wrongAfter >= CLASSIC_GUESS_LIMIT,
      view: {
        blur: classicMode === 'character' ? 0 : step.blur,
        zoom: classicMode === 'character' ? 1 : step.zoom,
        frames: classicMode === 'opening' || classicMode === 'ending' ? 0 : Math.min(secret.frameUrls.length || 1, step.frames),
        clipSeconds: step.clipSeconds,
        extraHints: [
          flags.year && secret.year ? `Year: ${secret.year}` : null,
          flags.studio && secret.studio ? `Studio: ${secret.studio}` : null,
          flags.trait && secret.trait ? secret.trait : null,
        ].filter((item): item is string => Boolean(item)),
      },
      now,
    };
  }
  if (mode === 'character') {
    const animeId = Number(message.animeId);
    const guess = arcade.data.byId.get(animeId);
    if (!guess) throw new Error('Pick a title from the list.');
    const correct = guess.id === secret.animeId;
    const wrongAfter = correct ? state.you.tries.length : state.you.tries.length + 1;
    const step = revealStep('character', 'daily', wrongAfter);
    const flags = classicHints('character', 'daily', wrongAfter);
    const extraHints = [
      flags.role && secret.role ? `Role: ${secret.role === 'MAIN' ? 'Lead' : 'Support'}` : null,
      flags.trait && secret.trait ? secret.trait : null,
      flags.year && secret.year ? `Year: ${secret.year}` : null,
      flags.studio && secret.studio ? `Studio: ${secret.studio}` : null,
    ].filter((item): item is string => Boolean(item));
    return {
      label: displayTitle(guess.titles),
      correct,
      miss: !correct,
      exhausted: !correct && wrongAfter >= CLASSIC_GUESS_LIMIT,
      view: {
        blur: 0,
        zoom: 1,
        frames: Math.min(secret.frameUrls.length || 1, correct ? secret.frameUrls.length : step.frames),
        clipSeconds: 0,
        extraHints,
      },
      now,
    };
  }

  const animeId = Number(message.animeId);
  const guess = asAnidle(arcade.data.byId.get(animeId)) ?? arcade.data.byId.get(animeId);
  if (!guess) throw new Error('Pick a title from the list.');
  const mystery = asAnidle(arcade.data.byId.get(secret.animeId ?? -1));
  if (mode === 'anidle-easy' || mode === 'anidle-hard') {
    if (!mystery || !asAnidle(guess)) throw new Error('That title cannot be compared.');
    const playable = asAnidle(guess);
    if (!playable) throw new Error('That title cannot be compared.');
    const hintMode: AnidleMode = mode === 'anidle-hard' ? 'hard' : 'easy';
    const comparison = compareAnidle(mystery, playable);
    const guessesAfter = state.you.tries.length + 1;
    const hints = materializeHints(hintMode, guessesAfter, mystery);
    const ranges = state.you.ranges ? narrowRanges(state.you.ranges, playable, comparison) : undefined;
    const seasonsLeft = narrowSeasons(state.you.seasonsLeft, playable.season, comparison.season.status);
    return {
      label: displayTitle(playable.titles),
      correct: comparison.correct,
      miss: !comparison.correct,
      row: buildRow(playable, comparison),
      ranges,
      seasonsLeft,
      known: {
        studios: mergeKnown(state.you.known.studios, comparison.studios),
        genres: mergeKnown(state.you.known.genres, comparison.genres),
        tags: mergeKnown(state.you.known.tags, comparison.tags),
      },
      hintTags: hints.tags,
      synopsis: hints.synopsis,
      showCover: hints.showCover,
      now,
    };
  }

  const classicMode = mode === 'opening' || mode === 'ending' ? mode : 'screenshot';
  const correct = guess.id === secret.animeId;
  const wrongAfter = correct ? state.you.tries.length : state.you.tries.length + 1;
  const step = revealStep(classicMode, 'daily', wrongAfter);
  const flags = classicHints(classicMode, 'daily', wrongAfter);
  const extraHints = [
    flags.year && secret.year ? `Year: ${secret.year}` : null,
    flags.studio && secret.studio ? `Studio: ${secret.studio}` : null,
  ].filter((item): item is string => Boolean(item));
  return {
    label: displayTitle(guess.titles),
    correct,
    miss: !correct,
    exhausted: !correct && wrongAfter >= CLASSIC_GUESS_LIMIT,
    view: {
      blur: correct ? 0 : step.blur,
      zoom: correct ? 1 : step.zoom,
      frames: classicMode === 'screenshot' ? Math.min(secret.frameUrls.length || 1, correct ? secret.frameUrls.length : step.frames) : 0,
      clipSeconds: correct ? 30 : step.clipSeconds,
      extraHints,
    },
    now,
  };
}
