import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CATEGORIES } from '../../shared/krillion';
import type { PublicState, RoomSettings } from '../../shared/multiplayer';
import { AnidleBoard } from '../components/AnidleBoard';
import { SearchBox } from '../components/SearchBox';
import { connectRoom, recallRoom, rememberRoom, resetRoom, roomState, sendRoom, subscribeRoom } from '../room';

const MODES: { id: RoomSettings['mode']; label: string }[] = [
  { id: 'anidle-easy', label: 'Anidle Easy' },
  { id: 'anidle-hard', label: 'Anidle Hard' },
  { id: 'krillion', label: 'Krillion' },
  { id: 'screenshot', label: 'Screenshot' },
  { id: 'character', label: 'Character' },
  { id: 'opening', label: 'Opening' },
  { id: 'ending', label: 'Ending' },
];

function codeFromPath(pathname: string): string {
  const part = pathname.split('/').filter(Boolean)[1] || '';
  return /^[A-Z0-9]{4,6}$/i.test(part) ? part.toUpperCase() : '';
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
  const joined = useRef(false);
  const media = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    connectRoom();
    return subscribeRoom((message) => {
      if (message.type === 'state' && message.state) {
        setState(message.state);
        setError('');
        rememberRoom(message.state.code, message.state.youId, recallRoom()?.name || name);
        if (!location.pathname.toUpperCase().endsWith(message.state.code)) navigate(`/play/${message.state.code}`, { replace: true });
      } else if (message.type === 'error' && message.message) setError(message.message);
    });
  }, [location.pathname, name, navigate]);

  useEffect(() => {
    if (!pathCode || joined.current || roomState()?.code === pathCode) return;
    const memory = recallRoom();
    if (memory?.code === pathCode) {
      joined.current = true;
      sendRoom({ type: 'rejoin', code: pathCode, playerId: memory.playerId });
    }
  }, [pathCode]);

  useEffect(() => {
    const node = media.current;
    const clip = state?.you.view.clipSeconds || 0;
    if (!node || !clip) return undefined;
    const onTime = () => {
      if (node.currentTime >= clip) node.pause();
    };
    node.addEventListener('timeupdate', onTime);
    return () => node.removeEventListener('timeupdate', onTime);
  }, [state?.you.view.clipSeconds, state?.roundIndex]);

  function create() {
    setError('');
    resetRoom();
    connectRoom();
    joined.current = true;
    sendRoom({ type: 'create', name: name || 'Guest' });
  }

  function join() {
    setError('');
    resetRoom();
    connectRoom();
    joined.current = true;
    sendRoom({ type: 'join', code: joinCode, name: name || 'Guest' });
  }

  const you = state?.players.find((player) => player.id === state.youId);
  const host = Boolean(you?.host);
  const settings = state?.settings;
  const playing = state?.phase === 'playing';
  const anidle = settings?.mode === 'anidle-easy' || settings?.mode === 'anidle-hard';
  const krillion = settings?.mode === 'krillion';
  const audio = settings?.mode === 'opening' || settings?.mode === 'ending';
  const visual = settings?.mode === 'screenshot' || settings?.mode === 'character';

  if (!state) {
    return (
      <section className="lobby-gate">
        <p className="kicker">Multiplayer</p>
        <h1>Same mystery. Live scoreboard.</h1>
        <p className="lede">Make a room, share the four-letter code, and ready up. No account.</p>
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

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="kicker">Room</p>
          <h1 data-testid="room-code">{state.code}</h1>
          <p className="lede">
            Round {Math.min(state.roundIndex + 1, state.roundCount)} / {state.roundCount}
            {state.deadline ? ` · ${Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000))}s` : ''}
          </p>
        </div>
        {state.phase === 'lobby' && host && settings && (
          <div className="setup compact">
            <label>
              Mode
              <select
                value={settings.mode}
                onChange={(event) => {
                  const mode = event.target.value as RoomSettings['mode'];
                  const next: RoomSettings = {
                    ...settings,
                    mode,
                    rounds: mode === 'krillion' ? 7 : 3,
                    timerSeconds: mode === 'krillion' ? 30 : mode.startsWith('anidle') ? 180 : 60,
                  };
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
                value={settings.rounds}
                onChange={(event) => sendRoom({ type: 'settings', settings: { ...settings, rounds: Number(event.target.value) } })}
              />
            </label>
            <label>
              Timer seconds, 0 for untimed
              <input
                type="number"
                min={0}
                max={300}
                value={settings.timerSeconds ?? 0}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  sendRoom({ type: 'settings', settings: { ...settings, timerSeconds: value <= 0 ? null : value } });
                }}
              />
            </label>
            {settings.mode === 'krillion' && (
              <label>
                Category
                <select
                  value={settings.category}
                  onChange={(event) => sendRoom({ type: 'settings', settings: { ...settings, category: event.target.value } })}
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
          </div>
        )}
      </div>
      {error && <p className="warn">{error}</p>}
      <div className="match">
        <aside>
          <h2>Players</h2>
          <ul className="roster">
            {state.players.map((player) => (
              <li key={player.id} data-testid="player-row">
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
                <small>
                  {player.solved ? 'solved' : `${player.guesses} guesses`}
                  {state.phase !== 'lobby' && player.elevation ? ` · ${player.elevation}m` : ''}
                </small>
              </li>
            ))}
          </ul>
          {state.phase === 'lobby' && (
            <button type="button" data-testid="ready-button" className={you?.ready ? 'solid' : ''} onClick={() => sendRoom({ type: 'ready', ready: !you?.ready })}>
              {you?.ready ? 'Ready' : 'Ready up'}
            </button>
          )}
          {state.phase === 'lobby' && host && (
            <button type="button" data-testid="start-match" className="solid" onClick={() => sendRoom({ type: 'start' })}>
              Start match
            </button>
          )}
        </aside>
        <div>
          {playing && <h2 data-testid="round-prompt">{state.prompt || 'Get ready'}</h2>}
          {playing && state.hint && (
            <details>
              <summary>Non-spoiler hint</summary>
              <p>{state.hint}</p>
            </details>
          )}
          {playing && anidle && (
            <AnidleBoard
              ranges={state.you.ranges}
              seasons={state.you.seasonsLeft}
              known={state.you.known}
              rows={state.you.rows}
              coverUrl={state.you.showCover ? `/api/media/room/${state.code}/cover?pid=${state.youId}` : null}
            />
          )}
          {playing && visual && (
            <div
              className="frames"
              style={{
                ['--blur' as string]: `${state.you.view.blur}px`,
                ['--zoom' as string]: String(state.you.view.zoom),
              }}
            >
              {Array.from({ length: Math.max(1, state.you.view.frames) }, (_, index) => (
                <img key={index} alt="" src={`/api/media/room/${state.code}/frame/${index}`} style={{ objectPosition: `${state.focusX}% ${state.focusY}%` }} />
              ))}
            </div>
          )}
          {playing && audio && (
            <div className="audio-only">
              <video key={`${state.code}-${state.roundIndex}`} ref={media} src={`/api/media/room/${state.code}/audio`} playsInline />
              <button type="button" className="solid" onClick={() => void media.current?.play()}>
                Play {state.you.view.clipSeconds}s clip
              </button>
            </div>
          )}
          {playing && state.you.view.extraHints.length > 0 && <p className="hint-note">{state.you.view.extraHints.join(' · ')}</p>}
          {playing && state.you.hintTags.length > 0 && <p className="hint-note">Tags: {state.you.hintTags.join(', ')}</p>}
          {playing && state.you.synopsis && <p className="hint-note">{state.you.synopsis}</p>}
          {playing && krillion && (
            <form
              className={state.you.feedback === 'miss' ? 'prompt-card shake' : 'prompt-card'}
              onSubmit={(event) => {
                event.preventDefault();
                sendRoom({ type: 'guess', text });
                setText('');
              }}
            >
              <input data-testid="krillion-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="Your rare answer" />
              <button className="solid" type="submit">
                Submit
              </button>
              {state.you.krillionName && (
                <p className="best">
                  {state.you.krillionName} · {state.you.krillionMeters}m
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
              <button type="button" onClick={() => sendRoom({ type: 'lock' })}>
                Lock in
              </button>
            </form>
          )}
          {playing && !krillion && !you?.solved && (
            <SearchBox
              kind={settings?.mode === 'character' ? 'character' : anidle ? 'anidle' : 'anime'}
              placeholder={settings?.mode === 'character' ? 'Character name' : 'Anime title'}
              onPick={(hit) => sendRoom(settings?.mode === 'character' ? { type: 'guess', characterId: Number(hit.id) } : { type: 'guess', animeId: Number(hit.id) })}
            />
          )}
          {(state.phase === 'reveal' || state.phase === 'finished') && (
            <article className="reveal">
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
          {state.phase === 'finished' && (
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
          {playing && host && settings?.timerSeconds == null && (
            <button type="button" onClick={() => sendRoom({ type: 'end' })}>
              End round
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
