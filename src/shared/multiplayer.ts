import type {
  AnidleRow,
  GameMode,
  KnownFacets,
  PersonalView,
  Phase,
  Ranges,
  Season,
} from './types';

export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface RoomSettings {
  mode: GameMode;
  rounds: number;
  timerSeconds: number | null;
  category: string;
}

export interface Secret {
  label: string;
  sublabel: string;
  animeId?: number;
  characterId?: number;
  promptId?: string;
  answers?: { name: string; aliases: string[]; points: number }[];
  frameUrls: string[];
  audioUrl: string | null;
  year: number | null;
  studio: string | null;
  role: string | null;
  trait: string | null;
  series: string | null;
  tags: string[];
  synopsis: string;
  coverUrl: string | null;
}

export interface Presentation {
  prompt: string;
  hint: string | null;
  media: 'frames' | 'portrait' | 'audio' | 'video' | 'none';
  focusX: number;
  focusY: number;
  category: string | null;
}

export interface RoundInit {
  secret: Secret;
  presentation: Presentation;
  ranges: Ranges | null;
  seasonsLeft: Season[];
  view: PersonalView;
  now: number;
}

export interface ProgressInput {
  label: string;
  correct: boolean;
  duplicate?: boolean;
  weaker?: boolean;
  miss?: boolean;
  suggestion?: string | null;
  suggestions?: string[];
  meters?: number;
  points?: number;
  exhausted?: boolean;
  row?: AnidleRow;
  ranges?: Ranges;
  seasonsLeft?: Season[];
  known?: KnownFacets;
  hintTags?: string[];
  synopsis?: string | null;
  showCover?: boolean;
  view?: PersonalView;
  now: number;
}

interface PlayerInternal {
  id: string;
  name: string;
  color: string;
  ready: boolean;
  connected: boolean;
  score: number;
  guesses: number;
  solved: boolean;
  roundMeters: number;
  solvedAt: number | null;
  rows: AnidleRow[];
  ranges: Ranges | null;
  seasonsLeft: Season[];
  known: KnownFacets;
  hintTags: string[];
  synopsis: string | null;
  showCover: boolean;
  suggestion: string | null;
  suggestions: string[];
  feedback: string | null;
  feedbackNonce: number;
  krillionName: string | null;
  krillionPoints: number;
  historyLabels: string[];
  view: PersonalView;
}

interface RoomInternal {
  code: string;
  hostId: string;
  settings: RoomSettings;
  phase: Phase;
  players: PlayerInternal[];
  roundIndex: number;
  secret: Secret | null;
  presentation: Presentation;
  deadline: number | null;
  emptySince: number | null;
}

export interface PublicPlayer {
  id: string;
  name: string;
  color: string;
  ready: boolean;
  host: boolean;
  connected: boolean;
  score: number;
  guesses: number;
  solved: boolean;
  elevation: number;
  revealAnswer: string | null;
  history: string[] | null;
}

export interface PublicYou {
  rows: AnidleRow[];
  ranges: Ranges | null;
  seasonsLeft: Season[];
  known: KnownFacets;
  hintTags: string[];
  synopsis: string | null;
  showCover: boolean;
  suggestion: string | null;
  suggestions: string[];
  feedback: string | null;
  feedbackNonce: number;
  krillionName: string | null;
  krillionPoints: number;
  krillionMeters: number;
  tries: string[];
  view: PersonalView;
}

export interface PublicState {
  code: string;
  phase: Phase;
  settings: RoomSettings;
  youId: string;
  players: PublicPlayer[];
  roundIndex: number;
  roundCount: number;
  deadline: number | null;
  prompt: string;
  hint: string | null;
  media: Presentation['media'];
  focusX: number;
  focusY: number;
  category: string | null;
  you: PublicYou;
  revealLabel: string | null;
  revealSub: string | null;
}

const COLORS = ['#ff4d8d', '#3ee0c5', '#f0c27a', '#8eb6ff', '#c084fc', '#ff8b5c', '#d6f58a', '#ffd0e8'];

const MODES: GameMode[] = [
  'anidle-easy',
  'anidle-hard',
  'krillion',
  'screenshot',
  'character',
  'opening',
  'ending',
];

export const DEFAULT_SETTINGS: RoomSettings = {
  mode: 'anidle-easy',
  rounds: 3,
  timerSeconds: 180,
  category: 'mixed',
};

const EMPTY_VIEW: PersonalView = { blur: 0, zoom: 1, frames: 0, clipSeconds: 0, extraHints: [] };

const EMPTY_PRESENTATION: Presentation = {
  prompt: '',
  hint: null,
  media: 'none',
  focusX: 50,
  focusY: 50,
  category: null,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function cleanName(name: string): string {
  const cleaned = name.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  return cleaned || 'Guest';
}

export function sanitizeSettings(input: Partial<RoomSettings> | null | undefined): RoomSettings {
  const mode = input && MODES.includes(input.mode as GameMode) ? (input.mode as GameMode) : DEFAULT_SETTINGS.mode;
  const krillion = mode === 'krillion';
  let rounds = input && typeof input.rounds === 'number' ? Math.round(input.rounds) : krillion ? 7 : 3;
  if (!Number.isFinite(rounds)) rounds = krillion ? 7 : 3;
  rounds = krillion ? clamp(rounds, 3, 7) : clamp(rounds, 1, 5);
  let timerSeconds: number | null;
  if (input && input.timerSeconds === null) timerSeconds = null;
  else if (input && typeof input.timerSeconds === 'number' && Number.isFinite(input.timerSeconds)) {
    timerSeconds = krillion ? clamp(Math.round(input.timerSeconds), 10, 90) : clamp(Math.round(input.timerSeconds), 20, 300);
  } else timerSeconds = krillion ? 30 : mode === 'anidle-easy' || mode === 'anidle-hard' ? 180 : 60;
  const category = (input?.category || 'mixed').toString().slice(0, 32);
  return { mode, rounds, timerSeconds, category };
}

export function speedScore(guesses: number, secondsLeft: number): number {
  const base = Math.max(25, 130 - Math.max(0, guesses - 1) * 18);
  return base + Math.max(0, Math.min(180, secondsLeft));
}

function makeCode(rand: () => number): string {
  let code = '';
  for (let i = 0; i < 4; i += 1) code += ROOM_ALPHABET[Math.floor(rand() * ROOM_ALPHABET.length)];
  return code;
}

function blankPlayer(id: string, name: string, color: string): PlayerInternal {
  return {
    id,
    name,
    color,
    ready: false,
    connected: true,
    score: 0,
    guesses: 0,
    solved: false,
    roundMeters: 0,
    solvedAt: null,
    rows: [],
    ranges: null,
    seasonsLeft: [],
    known: { studios: [], genres: [], tags: [] },
    hintTags: [],
    synopsis: null,
    showCover: false,
    suggestion: null,
    suggestions: [],
    feedback: null,
    feedbackNonce: 0,
    krillionName: null,
    krillionPoints: 0,
    historyLabels: [],
    view: { ...EMPTY_VIEW },
  };
}

function resetRound(player: PlayerInternal, init: RoundInit): void {
  player.guesses = 0;
  player.solved = false;
  player.roundMeters = 0;
  player.solvedAt = null;
  player.rows = [];
  player.ranges = init.ranges ? { year: [...init.ranges.year], episodes: [...init.ranges.episodes], score: [...init.ranges.score] } : null;
  player.seasonsLeft = [...init.seasonsLeft];
  player.known = { studios: [], genres: [], tags: [] };
  player.hintTags = [];
  player.synopsis = null;
  player.showCover = false;
  player.suggestion = null;
  player.suggestions = [];
  player.feedback = null;
  player.krillionName = null;
  player.krillionPoints = 0;
  player.historyLabels = [];
  player.view = { ...init.view, extraHints: [...init.view.extraHints] };
}

function connected(room: RoomInternal): PlayerInternal[] {
  return room.players.filter((player) => player.connected);
}

export class RoomBook {
  private rooms = new Map<string, RoomInternal>();
  private seq = 1;

  constructor(private rand: () => number = Math.random) {}

  create(name: string): { playerId: string; state: PublicState } {
    let code = makeCode(this.rand);
    for (let attempt = 0; this.rooms.has(code) && attempt < 8; attempt += 1) code = makeCode(this.rand);
    if (this.rooms.has(code)) code = `${code}${this.seq}`;
    const playerId = `p${this.seq++}`;
    const player = blankPlayer(playerId, cleanName(name), COLORS[0]);
    const room: RoomInternal = {
      code,
      hostId: playerId,
      settings: { ...DEFAULT_SETTINGS },
      phase: 'lobby',
      players: [player],
      roundIndex: 0,
      secret: null,
      presentation: { ...EMPTY_PRESENTATION },
      deadline: null,
      emptySince: null,
    };
    this.rooms.set(code, room);
    return { playerId, state: this.project(code, playerId) };
  }

  join(code: string, name: string): { playerId: string; state: PublicState } | { error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { error: 'Room not found' };
    if (room.phase !== 'lobby') return { error: 'That match already started' };
    if (room.players.length >= 8) return { error: 'Room is full' };
    const playerId = `p${this.seq++}`;
    room.players.push(blankPlayer(playerId, cleanName(name), COLORS[room.players.length % COLORS.length]));
    room.emptySince = null;
    return { playerId, state: this.project(room.code, playerId) };
  }

  reconnect(code: string, playerId: string): { state: PublicState } | { error: string } {
    const room = this.rooms.get(code.toUpperCase());
    const player = room?.players.find((item) => item.id === playerId);
    if (!room || !player) return { error: 'Rejoin failed' };
    player.connected = true;
    room.emptySince = null;
    return { state: this.project(room.code, playerId) };
  }

  disconnect(code: string, playerId: string, now = Date.now()): void {
    const room = this.rooms.get(code);
    const player = room?.players.find((item) => item.id === playerId);
    if (!room || !player) return;
    player.connected = false;
    player.ready = false;
    const live = connected(room);
    if (!live.length) {
      room.emptySince = now;
      return;
    }
    if (room.hostId === playerId) room.hostId = live[0].id;
    if (room.phase === 'playing' && live.every((item) => item.solved)) this.enterReveal(room);
  }

  updateSettings(code: string, playerId: string, settings: Partial<RoomSettings>): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.hostId !== playerId) return { error: 'Only the host can change settings' };
    if (room.phase !== 'lobby') return { error: 'Settings lock once the match starts' };
    room.settings = sanitizeSettings(settings);
    for (const player of room.players) player.ready = false;
    return { state: this.project(code, playerId) };
  }

  setReady(code: string, playerId: string, ready: boolean): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.phase !== 'lobby') return { error: 'The match has already started' };
    const player = this.player(room, playerId);
    player.ready = ready;
    return { state: this.project(code, playerId) };
  }

  start(code: string, playerId: string, init: RoundInit): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.hostId !== playerId) return { error: 'Only the host can start' };
    if (room.phase !== 'lobby') return { error: 'Match already started' };
    const live = connected(room);
    if (live.length < 2) return { error: 'Need at least two players' };
    if (!live.every((player) => player.ready)) return { error: 'Everyone needs to ready up' };
    room.roundIndex = 0;
    for (const player of room.players) player.score = 0;
    this.begin(room, init);
    return { state: this.project(code, playerId) };
  }

  applyProgress(code: string, playerId: string, input: ProgressInput): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.phase !== 'playing') return { error: 'Round is not live' };
    const player = this.player(room, playerId);
    if (!player.connected) return { error: 'Disconnected' };
    if (player.solved) return { error: 'You already finished this round' };
    if (input.duplicate || player.historyLabels.includes(input.label)) {
      player.feedback = 'duplicate';
      player.feedbackNonce += 1;
      return { state: this.project(code, playerId) };
    }

    const krillion = room.settings.mode === 'krillion';
    if (krillion && input.weaker) {
      player.feedback = 'weaker';
      player.feedbackNonce += 1;
      player.suggestion = null;
      return { state: this.project(code, playerId) };
    }

    player.historyLabels.push(input.label);
    player.guesses += 1;
    player.feedbackNonce += 1;
    if (input.row) player.rows.push(input.row);
    if (input.ranges) player.ranges = input.ranges;
    if (input.seasonsLeft) player.seasonsLeft = input.seasonsLeft;
    if (input.known) player.known = input.known;
    if (input.hintTags) player.hintTags = input.hintTags;
    if (input.synopsis !== undefined) player.synopsis = input.synopsis;
    if (input.showCover !== undefined) player.showCover = input.showCover;
    if (input.view) player.view = input.view;
    player.suggestion = input.suggestion ?? null;
    player.suggestions = input.suggestions ?? [];

    if (krillion && input.meters && input.meters > player.roundMeters) {
      const delta = input.meters - player.roundMeters;
      player.roundMeters = input.meters;
      player.krillionPoints = input.points ?? player.krillionPoints;
      player.krillionName = input.label;
      player.score += delta;
      player.feedback = 'match';
    } else if (input.correct && !krillion) {
      player.solved = true;
      player.solvedAt = input.now;
      player.feedback = 'correct';
      const left = room.deadline ? Math.max(0, Math.ceil((room.deadline - input.now) / 1000)) : 0;
      player.score += speedScore(player.guesses, left);
    } else if (input.exhausted) {
      player.solved = true;
      player.solvedAt = input.now;
      player.feedback = 'exhausted';
    } else if (input.miss || !input.correct) {
      player.feedback = input.suggestion ? 'suggest' : 'miss';
    }

    if (!krillion && connected(room).every((item) => item.solved)) this.enterReveal(room);
    return { state: this.project(code, playerId) };
  }

  lock(code: string, playerId: string): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.phase !== 'playing' || room.settings.mode !== 'krillion') return { error: 'Nothing to lock' };
    const player = this.player(room, playerId);
    player.solved = true;
    player.solvedAt = Date.now();
    player.feedback = 'locked';
    player.feedbackNonce += 1;
    if (connected(room).every((item) => item.solved)) this.enterReveal(room);
    return { state: this.project(code, playerId) };
  }

  expire(code: string, now: number): boolean {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'playing' || room.deadline == null || now < room.deadline) return false;
    for (const player of connected(room)) {
      if (!player.solved) {
        player.solved = true;
        player.feedback = 'time';
      }
    }
    this.enterReveal(room);
    return true;
  }

  endRound(code: string, playerId: string): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.hostId !== playerId) return { error: 'Only the host can end the round' };
    if (room.phase !== 'playing') return { error: 'Round is not live' };
    this.enterReveal(room);
    return { state: this.project(code, playerId) };
  }

  next(code: string, playerId: string, init: RoundInit | null): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.hostId !== playerId) return { error: 'Only the host can continue' };
    if (room.phase !== 'reveal') return { error: 'Still playing' };
    if (room.roundIndex + 1 >= room.settings.rounds) {
      room.phase = 'finished';
      room.deadline = null;
      return { state: this.project(code, playerId) };
    }
    if (!init) return { error: 'Missing the next mystery' };
    room.roundIndex += 1;
    this.begin(room, init);
    return { state: this.project(code, playerId) };
  }

  rematch(code: string, playerId: string): { state: PublicState } | { error: string } {
    const room = this.require(code, playerId);
    if ('error' in room) return room;
    if (room.hostId !== playerId) return { error: 'Only the host can rematch' };
    if (room.phase !== 'finished' && room.phase !== 'reveal') return { error: 'Finish the match first' };
    room.phase = 'lobby';
    room.roundIndex = 0;
    room.secret = null;
    room.presentation = { ...EMPTY_PRESENTATION };
    room.deadline = null;
    for (const player of room.players) {
      player.ready = false;
      player.score = 0;
      player.guesses = 0;
      player.solved = false;
      player.roundMeters = 0;
      player.rows = [];
      player.historyLabels = [];
      player.krillionName = null;
      player.feedback = null;
    }
    return { state: this.project(code, playerId) };
  }

  secretOf(code: string): Secret | null {
    return this.rooms.get(code)?.secret ?? null;
  }

  mediaOf(code: string): { phase: Phase; secret: Secret | null } | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    return { phase: room.phase, secret: room.secret };
  }

  roomCodes(): string[] {
    return [...this.rooms.keys()];
  }

  prune(now: number, maxIdleMs = 120_000): void {
    for (const [code, room] of this.rooms) {
      if (room.emptySince != null && now - room.emptySince > maxIdleMs) this.rooms.delete(code);
    }
  }

  project(code: string, viewerId: string): PublicState {
    const room = this.rooms.get(code);
    if (!room) throw new Error('Room not found');
    const viewer = room.players.find((player) => player.id === viewerId);
    if (!viewer) throw new Error('Player not found');
    const revealed = room.phase === 'reveal' || room.phase === 'finished';
    return {
      code: room.code,
      phase: room.phase,
      settings: room.settings,
      youId: viewerId,
      players: [...room.players]
        .sort((a, b) => b.score - a.score || a.guesses - b.guesses || (a.solvedAt ?? Infinity) - (b.solvedAt ?? Infinity))
        .map((player) => ({
          id: player.id,
          name: player.name,
          color: player.color,
          ready: player.ready,
          host: player.id === room.hostId,
          connected: player.connected,
          score: player.score,
          guesses: player.guesses,
          solved: player.solved,
          elevation: player.roundMeters,
          revealAnswer: revealed ? player.krillionName || (player.solved ? player.historyLabels.at(-1) ?? null : null) : null,
          history: revealed ? [...player.historyLabels] : null,
        })),
      roundIndex: room.roundIndex,
      roundCount: room.settings.rounds,
      deadline: room.phase === 'playing' ? room.deadline : null,
      prompt: room.phase === 'lobby' ? '' : room.presentation.prompt,
      hint: room.phase === 'lobby' ? null : room.presentation.hint,
      media: room.phase === 'lobby' ? 'none' : room.presentation.media,
      focusX: room.presentation.focusX,
      focusY: room.presentation.focusY,
      category: room.presentation.category,
      you: {
        rows: viewer.rows,
        ranges: viewer.ranges,
        seasonsLeft: viewer.seasonsLeft,
        known: viewer.known,
        hintTags: viewer.hintTags,
        synopsis: viewer.synopsis,
        showCover: viewer.showCover,
        suggestion: viewer.suggestion,
        suggestions: viewer.suggestions,
        feedback: viewer.feedback,
        feedbackNonce: viewer.feedbackNonce,
        krillionName: viewer.krillionName,
        krillionPoints: viewer.krillionPoints,
        krillionMeters: viewer.roundMeters,
        tries: [...viewer.historyLabels],
        view: viewer.view,
      },
      revealLabel: revealed ? room.secret?.label ?? null : null,
      revealSub: revealed ? room.secret?.sublabel ?? null : null,
    };
  }

  private begin(room: RoomInternal, init: RoundInit): void {
    room.phase = 'playing';
    room.secret = init.secret;
    room.presentation = init.presentation;
    room.deadline = room.settings.timerSeconds ? init.now + room.settings.timerSeconds * 1000 : null;
    for (const player of room.players) resetRound(player, init);
  }

  private enterReveal(room: RoomInternal): void {
    room.phase = 'reveal';
    room.deadline = null;
  }

  private require(code: string, playerId: string): RoomInternal | { error: string } {
    const room = this.rooms.get(code);
    if (!room) return { error: 'Room not found' };
    if (!room.players.some((player) => player.id === playerId)) return { error: 'You are not in this room' };
    return room;
  }

  private player(room: RoomInternal, playerId: string): PlayerInternal {
    const player = room.players.find((item) => item.id === playerId);
    if (!player) throw new Error('missing player');
    return player;
  }
}
