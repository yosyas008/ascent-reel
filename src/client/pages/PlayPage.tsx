import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CATEGORIES, tierForPoints } from '../../shared/krillion';
import type { PublicState, RoomSettings } from '../../shared/multiplayer';
import { AnidleBoard } from '../components/AnidleBoard';
import { DepthReadout } from '../components/DepthReadout';
import { OceanDive } from '../components/OceanDive';
import { KrillionPartyBoard, KrillionPersonalReveal, KrillionStandings } from '../components/KrillionReveal';
import { ClipPlayer } from '../components/ClipPlayer';
import { RemoteImage } from '../components/RemoteImage';
import { SearchBox } from '../components/SearchBox';
import { clearRoomState, holdRoom, recallRoom, rememberRoom, resetRoom, roomState, sendRoom, subscribeRoom } from '../room';

const MODES: { id: RoomSettings['mode']; label: string }[] = [
  { id: 'anidle-easy', label: 'Animedle Easy' },
  { id: 'anidle-hard', label: 'Animedle Hard' },
  { id: 'krillion', label: 'Anillion' },
  { id: 'screenshot', label: 'Guess the Anime' },
  { id: 'character', label: 'Guess the Characters' },
  { id: 'opening', label: 'Guess the Opening' },
  { id: 'ending', label: 'Guess the Ending' },
];

const RULER_TICKS = [0, 1000, 1400, 2000, 2400, 3000, 3400, 4000, 5000, 5200, 6000, 7000];

function codeFromPath(pathname: string): string {
  const part = pathname.split('/').filter(Boolean)[1] || '';
  return /^[A-Z0-9]{4,6}$/i.test(part) ? part.toUpperCase() : '';
}

function useSeconds(deadline: number | null): number | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [deadline]);
  if (!deadline) return null;
  return Math.max(0, (deadline - now) / 1000);
}

export function PlayPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathCode = codeFromPath(location.pathname);
  const [state, setState] = useState<PublicState | null>(roomState());
  const [name, setName] = useState(recallRoom()?.name || '');
  const [joinCode, setJoinCode] = useState(pathCode);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [echo, setEcho] = useState('');
  const joined = useRef(false);
  const nameRef = useRef(name);
  const lockedNonce = useRef(-1);
  const pulseMarks = useRef<Record<string, string>>({});
  const [pulseId, setPulseId] = useState<string | null>(null);
  const [sinkToken, setSinkToken] = useState(0);
  const [sinkReady, setSinkReady] = useState(true);
  const sunkDepth = useRef(0);
  nameRef.current = name;
  const seconds = useSeconds(state?.deadline ?? null);

  useEffect(() => {
    const release = holdRoom();
    const unsubscribe = subscribeRoom((message) => {
      if (message.type === 'state' && message.state) {
        setState(message.state);
        setError('');
        rememberRoom(message.state.code, message.state.youId, recallRoom()?.name || nameRef.current);
        if (!location.pathname.toUpperCase().endsWith(message.state.code)) navigate(`/play/${message.state.code}`, { replace: true });
        if (message.state.settings.mode === 'krillion' && message.state.you.feedback === 'match' && message.state.phase === 'playing') {
          const nonce = message.state.you.feedbackNonce;
          if (lockedNonce.current !== nonce) {
            lockedNonce.current = nonce;
            window.setTimeout(() => sendRoom({ type: 'lock' }), 1200);
          }
        }
      } else if (message.type === 'error' && message.message) setError(message.message);
    });
    return () => {
      unsubscribe();
      release();
    };
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!pathCode || joined.current || roomState()?.code === pathCode) return;
    const memory = recallRoom();
    if (memory?.code === pathCode) {
      joined.current = true;
      sendRoom({ type: 'rejoin', code: pathCode, playerId: memory.playerId });
    }
  }, [pathCode]);

  useEffect(() => {
    if (!state) return undefined;
    let next: string | null = null;
    for (const player of state.players) {
      const mark = `${player.score}:${player.guesses}:${player.solved}`;
      if (pulseMarks.current[player.id] && pulseMarks.current[player.id] !== mark) next = player.id;
      pulseMarks.current[player.id] = mark;
    }
    if (!next) return undefined;
    setPulseId(next);
    const timer = window.setTimeout(() => setPulseId(null), 700);
    return () => window.clearTimeout(timer);
  }, [state]);

  const [draft, setDraft] = useState<RoomSettings>(state?.settings ?? { mode: 'anidle-easy', rounds: 3, timerSeconds: 180, category: 'mixed' });
  useEffect(() => {
    if (state?.settings) setDraft(state.settings);
  }, [state?.settings]);

  function create() {
    setError('');
    resetRoom();
    joined.current = true;
    sendRoom({ type: 'create', name: name || 'Guest' });
  }

  function join() {
    setError('');
    clearRoomState();
    joined.current = true;
    sendRoom({ type: 'join', code: joinCode, name: name || 'Guest' });
  }

  const liveDepth = state?.players.find((player) => player.id === state.youId)?.score ?? 0;
  useEffect(() => {
    if (!state || state.settings.mode !== 'krillion') return;
    if (liveDepth > sunkDepth.current) {
      sunkDepth.current = liveDepth;
      setSinkReady(false);
      setSinkToken((value) => value + 1);
    }
  }, [liveDepth, state]);

  if (!state) {
    return (
      <section className="lobby-gate">
        <p className="kicker">Multiplayer</p>
        <h1>Same mystery. Live scoreboard.</h1>
        <p className="lede">Make a room and share the code. The host starts when at least two players are in. No account.</p>
        <label>
          Display name
          <input data-testid="display-name" value={name} maxLength={16} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="row-actions">
          <button type="button" className="solid" data-testid="create-room" onClick={create}>
            Create room
          </button>
        </div>
        <label>
          Room code
          <input data-testid="join-code" value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} />
        </label>
        <button type="button" data-testid="join-room" onClick={join}>
          Join room
        </button>
        {error && <p className="warn">{error}</p>}
      </section>
    );
  }

  const you = state.players.find((player) => player.id === state.youId);
  const host = Boolean(you?.host);
  const settings = draft ?? state.settings;
  const playing = state.phase === 'playing';
  const anidle = settings.mode === 'anidle-easy' || settings.mode === 'anidle-hard';
  const krillion = settings.mode === 'krillion';
  const audio = settings.mode === 'opening' || settings.mode === 'ending';
  const visual = settings.mode === 'screenshot' || settings.mode === 'character';
  const clock = settings.timerSeconds || 25;
  const hot = seconds !== null && seconds <= 6;
  const fuse = seconds === null ? 100 : Math.max(0, Math.min(100, (seconds / clock) * 100));
  const depth = you?.score ?? 0;
  const tier = tierForPoints(state.you.krillionPoints || 1);
  const matched = state.you.feedback === 'match' || state.you.feedback === 'locked';

  return (
    <section className="mp">
      <header className={krillion && state.phase !== 'lobby' ? 'mp-bar slim' : 'mp-bar'}>
        <div>
          <p className="kicker">Room</p>
          <div className="mp-code" data-testid="room-code">
            {state.code}
          </div>
          <p className="mp-meta">
            Round {Math.min(state.roundIndex + 1, state.roundCount)} / {state.roundCount}
            {seconds !== null ? ` · ${Math.min(clock, Math.ceil(seconds))}s` : ''}
          </p>
        </div>
        <ul className="mp-players">
          {state.players.map((player) => (
            <li key={player.id} data-testid="player-row" className={pulseId === player.id ? 'mp-pulse' : ''}>
              <i style={{ background: player.color }} />
              <span>
                {player.name}
                {player.host ? ' · host' : ''}
                {!player.connected ? ' · away' : ''}
              </span>
              <strong>
                {player.score}
                {krillion ? 'm' : ''}
              </strong>
              <small>{player.solved ? 'solved' : `${player.guesses} ${player.guesses === 1 ? 'guess' : 'guesses'}`}</small>
            </li>
          ))}
        </ul>
        {state.phase === 'lobby' && host && (
          <div className="mp-settings">
            <label>
              Mode
              <select
                value={draft.mode}
                onChange={(event) => {
                  const mode = event.target.value as RoomSettings['mode'];
                  const next: RoomSettings = {
                    ...draft,
                    mode,
                    rounds: mode === 'krillion' ? 7 : 3,
                    timerSeconds: mode === 'krillion' ? 25 : mode.startsWith('anidle') ? 180 : 60,
                  };
                  setDraft(next);
                  sendRoom({ type: 'settings', settings: next });
                }}
              >
                {MODES.map((mode) => (
                  <option key={mode.id} value={mode.id}>
                    {mode.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Rounds
              <input
                type="number"
                min={settings.mode === 'krillion' ? 3 : 1}
                max={settings.mode === 'krillion' ? 7 : 5}
                value={draft.rounds}
                onChange={(event) => {
                  const next: RoomSettings = { ...draft, rounds: Number(event.target.value) };
                  setDraft(next);
                  sendRoom({ type: 'settings', settings: next });
                }}
              />
            </label>
            <label>
              Timer seconds
              <input
                type="number"
                min={0}
                max={300}
                value={draft.timerSeconds ?? 0}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  const next: RoomSettings = { ...draft, timerSeconds: value <= 0 ? null : value };
                  setDraft(next);
                  sendRoom({ type: 'settings', settings: next });
                }}
              />
            </label>
            {settings.mode === 'krillion' && (
              <label>
                Category
                <select
                  value={draft.category}
                  onChange={(event) => {
                    const next: RoomSettings = { ...draft, category: event.target.value };
                    setDraft(next);
                    sendRoom({ type: 'settings', settings: next });
                  }}
                >
                  <option value="mixed">Mixed</option>
                  {CATEGORIES.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" data-testid="start-match" className="solid" onClick={() => sendRoom({ type: 'start' })}>
              Start match
            </button>
          </div>
        )}
      </header>
      {error && <p className="warn">{error}</p>}
      <div className="mp-stage">
        {state.phase === 'lobby' && <p className="lede">The host picks a mode and starts. Everyone plays the same mystery.</p>}
        {(playing || state.phase === 'reveal' || state.phase === 'finished') && krillion && (
          <div className={`ds-root ds-embed ${matched ? 'ds-diving' : ''} ${hot ? 'ds-hot' : ''}`} data-phase={matched ? 'feedback' : 'answering'}>
            <div className={`ds-edge ${hot ? 'danger' : ''}`} aria-hidden="true" />
            <OceanDive
              targetDepth={depth}
              points={state.you.krillionPoints}
              sinkToken={sinkToken}
              verdict={(state.phase === 'reveal' || state.phase === 'finished' || matched) && sinkReady}
              peers={state.players.map((player) => ({ id: player.id, depth: player.score, color: player.color, name: player.name, mine: player.id === state.youId }))}
              onArrive={() => setSinkReady(true)}
            />
            <div className="ds-scan" aria-hidden="true" />
            <div className="ds-ruler" aria-hidden="true">
              {RULER_TICKS.map((tick) => (
                <span key={tick} className="ds-tick" style={{ top: tick === 0 ? '12px' : `${(tick / 7000) * 100}%` }}>
                  {tick === 0 ? '0m' : `${tick.toLocaleString()}m`}
                </span>
              ))}
              <span className={`ds-you ${matched ? 'arrive' : ''}`} style={{ top: `calc(${Math.min(1, depth / 7000)} * (100% - 22px))` }}>
                YOU
              </span>
            </div>
            <header className="ds-hud">
              <div className="ds-pod">
                <span className="label">Depth</span>
                <DepthReadout meters={depth} />
              </div>
              <div className="ds-progress">
                <div className="ds-dots">
                  {Array.from({ length: state.roundCount }, (_, index) => (
                    <i key={index} className={index < state.roundIndex ? 'done' : index === state.roundIndex ? 'cur' : ''} />
                  ))}
                </div>
                <p className="ds-prompt-count">
                  Prompt {state.roundIndex + 1} of {state.roundCount}
                </p>
              </div>
              <div className="ds-pod score">
                <span className="label">Score</span>
                <strong className="ds-score-num">{Math.round(depth / 10)}</strong>
              </div>
            </header>
            <div className="ds-stage">
              {state.phase === 'finished' && sinkReady ? (
                <KrillionStandings
                  players={state.players}
                  youId={state.youId}
                  actions={
                    <>
                      {host && (
                        <button type="button" className="kr-next" data-testid="rematch" onClick={() => sendRoom({ type: 'rematch' })}>
                          Rematch
                        </button>
                      )}
                      <button
                        type="button"
                        className="kr-next kr-next-quiet"
                        onClick={() => {
                          resetRoom();
                          navigate('/play');
                        }}
                      >
                        Lobby
                      </button>
                    </>
                  }
                />
              ) : state.phase === 'reveal' && sinkReady ? (
                <KrillionPartyBoard
                  youName={state.you.krillionName}
                  youTier={tier.label}
                  youPoints={state.you.krillionPoints}
                  players={state.players}
                  youId={state.youId}
                  action={
                    host ? (
                      <button type="button" className="kr-next" onClick={() => sendRoom({ type: 'next' })}>
                        {state.roundIndex + 1 >= state.roundCount ? 'View results' : 'Next round'}
                      </button>
                    ) : null
                  }
                />
              ) : matched && !sinkReady ? null : matched && state.you.krillionName ? (
                <KrillionPersonalReveal
                  tierId={tier.id}
                  tierLabel={tier.label}
                  answer={state.you.krillionName}
                  points={state.you.krillionPoints}
                  meters={state.you.krillionMeters}
                  blurb={state.players.some((player) => player.connected && !player.solved) ? 'Waiting for the rest of the party…' : tier.blurb}
                />
              ) : (
                <div key={state.prompt} className={state.you.feedback === 'miss' ? 'ds-card shake' : 'ds-card'}>
                  <p className="rnd">Prompt {state.roundIndex + 1} of {state.roundCount}</p>
                  <h2 className="prompt" data-testid="round-prompt">
                    {state.prompt}
                  </h2>
                  <p className="hint">▼ rarer answers sink deeper ▼</p>
                  {state.hint && (
                    <details>
                      <summary>Spoiler-free hint</summary>
                      <p>{state.hint}</p>
                    </details>
                  )}
                </div>
              )}
            </div>
            {playing && !matched && !you?.solved && (
              <form
                className="ds-dock"
                onSubmit={(event) => {
                  event.preventDefault();
                  const guess = text.trim();
                  if (!guess) return;
                  setEcho(guess);
                  sendRoom({ type: 'guess', text: guess });
                  setText('');
                }}
              >
                {(state.you.feedback === 'miss' || state.you.feedback === 'suggest' || state.you.feedback === 'weaker' || state.you.feedback === 'duplicate') && echo && (
                  <p className="ds-echo" data-testid="krillion-echo">
                    “{echo}”: no echo. try again
                  </p>
                )}
                {state.you.suggestions.length > 0 && (
                  <div className="suggestions">
                    {state.you.suggestions.map((item) => (
                      <button key={item} type="button" onClick={() => sendRoom({ type: 'guess', text: item })}>
                        {item}
                      </button>
                    ))}
                  </div>
                )}
                <div className={`ds-dock-inner ${hot ? 'hot' : ''}`}>
                  <div className={`ds-sonar ${hot ? 'hot' : ''}`}>
                    <span className="ds-time-digits">{seconds === null ? '∞' : Math.min(clock, Math.ceil(seconds))}</span>
                  </div>
                  <div className="ds-input-wrap">
                    <input data-testid="krillion-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="type one answer…" autoComplete="off" />
                    <span className="ds-fuse" aria-hidden="true">
                      <span className="ds-fuse-fill" style={{ transform: `scaleX(${fuse / 100})` }} />
                    </span>
                  </div>
                  <button className="ds-dive-btn" type="submit">
                    Dive
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
        {playing && !krillion && (
          <div className={anidle ? 'anidle-page' : 'classic-page'}>
            <h2 className="round-title" data-testid="round-prompt">
              {state.prompt || 'Get ready'}
            </h2>
            {anidle && (
              <AnidleBoard
                ranges={state.you.ranges}
                seasons={state.you.seasonsLeft}
                known={state.you.known}
                rows={state.you.rows}
                coverUrl={state.you.showCover ? `/api/media/room/${state.code}/cover?pid=${state.youId}` : null}
              />
            )}
            {visual && (
              <div
                className={settings.mode === 'character' ? 'frames cast' : 'frames'}
                style={{ ['--blur' as string]: `${state.you.view.blur}px`, ['--zoom' as string]: String(state.you.view.zoom) }}
              >
                {Array.from({ length: Math.max(1, state.you.view.frames) }, (_, index) => (
                  <RemoteImage key={index} alt="" src={`/api/media/room/${state.code}/frame/${index}`} style={{ objectPosition: `${state.focusX}% ${state.focusY}%` }} />
                ))}
              </div>
            )}
            {audio && <ClipPlayer src={`/api/media/room/${state.code}/audio`} kind={state.media === 'video' ? 'video' : 'audio'} clipSeconds={state.you.view.clipSeconds || 2} sessionKey={`${state.code}-${state.roundIndex}`} />}
            {state.you.view.extraHints.length > 0 && <p className="hint-note">{state.you.view.extraHints.join(' · ')}</p>}
            {state.you.hintTags.length > 0 && <p className="hint-note">Tags: {state.you.hintTags.join(', ')}</p>}
            {state.you.synopsis && <p className="hint-note">{state.you.synopsis}</p>}
            {!you?.solved && (
              <>
                <SearchBox
                  kind={anidle ? 'anidle' : 'anime'}
                  placeholder={settings.mode === 'character' ? 'Anime title' : anidle ? 'Type your answer here' : 'Anime title'}
                  onPick={(hit) => sendRoom({ type: 'guess', animeId: Number(hit.id) })}
                />
                {(visual || audio) && (
                  <div className="row-actions">
                    <button type="button" className="outlined" onClick={() => sendRoom({ type: 'guess', skip: true })}>
                      Skip
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        {(state.phase === 'reveal' || state.phase === 'finished') && !krillion && (
          <article className="result-card text-only rise">
            <div>
              <h2>{state.revealLabel}</h2>
              {state.revealSub && <p>{state.revealSub}</p>}
              <ul className="roster">
                {state.players.map((player) => (
                  <li key={player.id}>
                    <span>{player.name}</span>
                    <strong>{player.revealAnswer || '—'}</strong>
                    <small>{(player.history || []).join(' → ')}</small>
                  </li>
                ))}
              </ul>
              {state.phase === 'reveal' && host && (
                <button type="button" className="solid" onClick={() => sendRoom({ type: 'next' })}>
                  {state.roundIndex + 1 >= state.roundCount ? 'View results' : 'Next round'}
                </button>
              )}
            </div>
          </article>
        )}
        {state.phase === 'finished' && !krillion && (
          <div data-testid="leaderboard">
            <h2>Match leaderboard</h2>
            <ol className="roster">
              {state.players.map((player, index) => (
                <li key={player.id}>
                  <span>
                    {index + 1}. {player.name}
                  </span>
                  <strong>
                    {player.score}
                    {krillion ? 'm' : ' pts'}
                  </strong>
                </li>
              ))}
            </ol>
            {host && (
              <button type="button" className="solid" data-testid="rematch" onClick={() => sendRoom({ type: 'rematch' })}>
                Rematch
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
