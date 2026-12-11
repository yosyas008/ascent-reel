import { describe, expect, it } from 'vitest';
import {
  RoomBook,
  sanitizeSettings,
  speedScore,
  type RoundInit,
} from '../src/shared/multiplayer';
import type { Secret } from '../src/shared/multiplayer';

function secret(label: string): Secret {
  return {
    label,
    sublabel: 'hidden sub',
    animeId: 16498,
    frameUrls: ['https://cdn.example.test/anilist.co/secret-frame.jpg'],
    audioUrl: 'https://cdn.example.test/animethemes.example/secret.ogg',
    coverUrl: 'https://cdn.example.test/anilist.co/secret-cover.jpg',
    year: 2013,
    studio: 'WIT STUDIO',
    role: null,
    trait: null,
    series: null,
    tags: ['Military'],
    synopsis: 'Do not leak this synopsis token SECRET_SYNOPSIS',
    answers: [{ name: 'Celestial Answer', aliases: [], points: 96 }],
  };
}

function init(label = 'ATTACK_ON_TITAN_SECRET'): RoundInit {
  return {
    secret: secret(label),
    presentation: {
      prompt: 'Which anime is this?',
      hint: null,
      media: 'frames',
      focusX: 40,
      focusY: 60,
      category: null,
    },
    ranges: { year: [1998, 2024], episodes: [1, 1100], score: [60, 95] },
    seasonsLeft: ['WINTER', 'SPRING', 'SUMMER', 'FALL'],
    view: { blur: 16, zoom: 2, frames: 1, clipSeconds: 0, extraHints: [] },
    now: 1_000_000,
  };
}

function pair(book = new RoomBook(() => 0.1)) {
  const host = book.create('Yosyas');
  const guest = book.join(host.state.code, 'Rin');
  if ('error' in guest) throw new Error(guest.error);
  return { book, code: host.state.code, hostId: host.playerId, guestId: guest.playerId };
}

describe('multiplayer room and round transitions', () => {
  it('rejects a start until two players are ready, and only the host can change settings', () => {
    const { book, code, hostId, guestId } = pair();
    expect(book.start(code, hostId, init()).error).toMatch(/ready/i);
    book.setReady(code, hostId, true);
    expect(book.start(code, hostId, init()).error).toMatch(/ready/i);

    const outsider = book.create('Other');
    expect(book.updateSettings(outsider.state.code, outsider.playerId, { mode: 'krillion' }).state?.settings.mode).toBe(
      'krillion',
    );
    expect(book.updateSettings(code, guestId, { rounds: 5 })).toEqual({ error: 'Only the host can change settings' });

    const updated = book.updateSettings(code, hostId, { mode: 'krillion', rounds: 9, timerSeconds: 30, category: 'onepiece' });
    if ('error' in updated) throw new Error(updated.error);
    expect(updated.state.settings).toMatchObject({ mode: 'krillion', rounds: 7, timerSeconds: 30, category: 'onepiece' });
    expect(updated.state.players.every((player) => !player.ready)).toBe(true);
    expect(sanitizeSettings({ mode: 'screenshot', timerSeconds: null }).timerSeconds).toBeNull();
  });

  it('shares one hidden mystery, tracks guesses, and reveals only when the round ends', () => {
    const { book, code, hostId, guestId } = pair();
    book.setReady(code, hostId, true);
    book.setReady(code, guestId, true);
    const started = book.start(code, hostId, init());
    if ('error' in started) throw new Error(started.error);
    expect(started.state.phase).toBe('playing');
    expect(started.state.prompt).toBe('Which anime is this?');

    const waiting = book.project(code, guestId);
    const blob = JSON.stringify(waiting);
    expect(blob).not.toContain('ATTACK_ON_TITAN_SECRET');
    expect(blob).not.toContain('SECRET_SYNOPSIS');
    expect(blob).not.toContain('anilist.co');
    expect(blob).not.toContain('animethemes');
    expect(blob).not.toContain('Celestial Answer');
    expect(waiting.you.ranges?.year).toEqual([1998, 2024]);

    const missed = book.applyProgress(code, guestId, {
      label: 'Naruto',
      correct: false,
      miss: true,
      now: 1_000_500,
      ranges: { year: [1999, 2024], episodes: [1, 1100], score: [60, 95] },
    });
    if ('error' in missed) throw new Error(missed.error);
    expect(missed.state.you.feedback).toBe('miss');
    expect(book.project(code, hostId).players.find((player) => player.id === guestId)?.guesses).toBe(1);
    expect(JSON.stringify(book.project(code, hostId))).not.toContain('Naruto');

    const solved = book.applyProgress(code, hostId, {
      label: 'ATTACK_ON_TITAN_SECRET',
      correct: true,
      now: 1_010_000,
    });
    if ('error' in solved) throw new Error(solved.error);
    expect(solved.state.phase).toBe('playing');
    expect(solved.state.you.feedback).toBe('correct');
    expect(JSON.stringify(book.project(code, guestId))).not.toContain('ATTACK_ON_TITAN_SECRET');

    const done = book.applyProgress(code, guestId, { label: 'Death Note', correct: true, now: 1_020_000 });
    if ('error' in done) throw new Error(done.error);
    expect(done.state.phase).toBe('reveal');
    expect(done.state.revealLabel).toBe('ATTACK_ON_TITAN_SECRET');
    expect(done.state.players.find((player) => player.id === hostId)?.history).toContain('ATTACK_ON_TITAN_SECRET');
    expect(done.state.players.find((player) => player.id === hostId)?.score).toBeGreaterThan(0);
  });

  it('walks rounds into a finished match and a rematch lobby', () => {
    const book = new RoomBook(() => 0.2);
    const host = book.create('Host');
    const guest = book.join(host.state.code, 'Guest');
    if ('error' in guest) throw new Error(guest.error);
    const code = host.state.code;
    book.updateSettings(code, host.playerId, { mode: 'screenshot', rounds: 2, timerSeconds: 60 });
    book.setReady(code, host.playerId, true);
    book.setReady(code, guest.playerId, true);
    book.start(code, host.playerId, init('ROUND_ONE'));
    book.applyProgress(code, host.playerId, { label: 'A', correct: true, now: 2_000 });
    book.applyProgress(code, guest.playerId, { label: 'B', correct: true, now: 3_000 });
    expect(book.project(code, host.playerId).phase).toBe('reveal');

    const mid = book.next(code, guest.playerId, init('ROUND_TWO'));
    expect(mid).toEqual({ error: 'Only the host can continue' });
    const next = book.next(code, host.playerId, init('ROUND_TWO'));
    if ('error' in next) throw new Error(next.error);
    expect(next.state.phase).toBe('playing');
    expect(next.state.roundIndex).toBe(1);
    expect(JSON.stringify(next.state)).not.toContain('ROUND_TWO');
    expect(next.state.players.every((player) => player.guesses === 0 && player.score > 0)).toBe(true);

    book.applyProgress(code, host.playerId, { label: 'C', correct: true, now: 4_000 });
    book.applyProgress(code, guest.playerId, { label: 'D', correct: true, now: 5_000 });
    const finished = book.next(code, host.playerId, null);
    if ('error' in finished) throw new Error(finished.error);
    expect(finished.state.phase).toBe('finished');
    expect(finished.state.revealLabel).toBe('ROUND_TWO');
    const leaderboard = finished.state.players.map((player) => player.score);
    expect(leaderboard[0]).toBeGreaterThanOrEqual(leaderboard[1]);

    const rematch = book.rematch(code, host.playerId);
    if ('error' in rematch) throw new Error(rematch.error);
    expect(rematch.state.phase).toBe('lobby');
    expect(rematch.state.players.every((player) => player.score === 0 && !player.ready)).toBe(true);
    expect(rematch.state.revealLabel).toBeNull();
  });

  it('scores krillion upgrades, locks the prompt, and expires on the shared clock', () => {
    const { book, code, hostId, guestId } = pair();
    book.updateSettings(code, hostId, { mode: 'krillion', rounds: 3, timerSeconds: 30, category: 'mixed' });
    book.setReady(code, hostId, true);
    book.setReady(code, guestId, true);
    const started = book.start(code, hostId, {
      ...init('Prompt about pirates'),
      presentation: {
        prompt: 'Name a Straw Hat.',
        hint: 'They sail together.',
        media: 'none',
        focusX: 50,
        focusY: 50,
        category: 'onepiece',
      },
      now: 10_000,
    });
    if ('error' in started) throw new Error(started.error);
    expect(started.state.deadline).toBe(40_000);

    book.applyProgress(code, hostId, { label: 'Luffy', correct: false, meters: 80, points: 8, now: 12_000 });
    const upgrade = book.applyProgress(code, hostId, {
      label: 'Jinbe',
      correct: false,
      meters: 340,
      points: 34,
      now: 15_000,
    });
    if ('error' in upgrade) throw new Error(upgrade.error);
    expect(upgrade.state.you.krillionMeters).toBe(340);
    expect(upgrade.state.you.krillionName).toBe('Jinbe');
    expect(upgrade.state.players.find((player) => player.id === hostId)?.score).toBe(340);

    const weaker = book.applyProgress(code, hostId, { label: 'Zoro', weaker: true, meters: 100, now: 16_000 });
    if ('error' in weaker) throw new Error(weaker.error);
    expect(weaker.state.you.feedback).toBe('weaker');
    expect(weaker.state.you.krillionMeters).toBe(340);

    expect(book.project(code, guestId).players.find((player) => player.id === hostId)?.revealAnswer).toBeNull();
    book.lock(code, hostId);
    book.lock(code, guestId);
    const revealed = book.project(code, guestId);
    expect(revealed.phase).toBe('reveal');
    expect(revealed.players.find((player) => player.id === hostId)?.revealAnswer).toBe('Jinbe');

    const timed = new RoomBook(() => 0.3);
    const a = timed.create('A');
    const b = timed.join(a.state.code, 'B');
    if ('error' in b) throw new Error(b.error);
    timed.updateSettings(a.state.code, a.playerId, { mode: 'anidle-hard', rounds: 1, timerSeconds: 20 });
    timed.setReady(a.state.code, a.playerId, true);
    timed.setReady(a.state.code, b.playerId, true);
    timed.start(a.state.code, a.playerId, { ...init('TIMED_SECRET'), now: 0 });
    expect(timed.expire(a.state.code, 19_000)).toBe(false);
    expect(timed.expire(a.state.code, 20_000)).toBe(true);
    expect(timed.project(a.state.code, a.playerId).phase).toBe('reveal');
    expect(timed.project(a.state.code, b.playerId).revealLabel).toBe('TIMED_SECRET');
  });

  it('keeps rooms isolated and refuses joins after the lobby', () => {
    const book = new RoomBook(() => 0.4);
    const first = book.create('One');
    const second = book.create('Two');
    expect(first.state.code).not.toBe(second.state.code);
    const guest = book.join(first.state.code, 'Pal');
    if ('error' in guest) throw new Error(guest.error);
    book.setReady(first.state.code, first.playerId, true);
    book.setReady(first.state.code, guest.playerId, true);
    book.start(first.state.code, first.playerId, init());
    expect(book.join(first.state.code, 'Late')).toEqual({ error: 'That match already started' });
    expect(book.project(second.state.code, second.playerId).phase).toBe('lobby');
    expect(speedScore(1, 30)).toBeGreaterThan(speedScore(4, 30));
  });
});
