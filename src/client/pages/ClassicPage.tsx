import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { ClassicState } from '../../shared/api';
import { utcDate } from '../../shared/text';
import { api, copyText } from '../api';
import { ClipPlayer } from '../components/ClipPlayer';
import { RemoteImage } from '../components/RemoteImage';
import { SearchBox } from '../components/SearchBox';
import { recordDaily } from '../stats';

const MODES = [
  ['screenshot', 'Guess The Anime'],
  ['character', 'Guess The Characters'],
  ['opening', 'Guess The Opening'],
  ['ending', 'Guess The Ending'],
] as const;

type Mode = (typeof MODES)[number][0];
type Variant = 'daily' | 'easy' | 'hard';

function isMode(value: string | undefined): value is Mode {
  return MODES.some(([mode]) => mode === value);
}

function variantLabel(variant: Variant): string {
  if (variant === 'easy') return 'Easy';
  if (variant === 'hard') return 'Hard';
  return 'Daily';
}

export function ClassicPage() {
  const params = useParams();
  const mode: Mode = isMode(params.mode) ? params.mode : 'screenshot';
  const [variant, setVariant] = useState<Variant>('daily');
  const [state, setState] = useState<ClassicState | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    let cancel = false;
    setState(null);
    setError('');
    api
      .startClassic(mode, variant)
      .then((next) => {
        if (!cancel) setState(next);
      })
      .catch((reason: Error) => {
        if (!cancel) setError(reason.message);
      });
    return () => {
      cancel = true;
    };
  }, [mode, variant, run]);

  useEffect(() => {
    if (!state?.tries.length || state.solved) {
      setShake(false);
      return undefined;
    }
    setShake(true);
    const id = window.setTimeout(() => setShake(false), 420);
    return () => window.clearTimeout(id);
  }, [state?.tries.length, state?.solved]);

  useEffect(() => {
    if (!state || variant !== 'daily') return;
    if (state.solved) recordDaily('classic', true, state.guesses, utcDate());
    if (state.failed) recordDaily('classic', false, 0, utcDate());
  }, [state, variant]);

  async function guess(id: string) {
    if (!state) return;
    try {
      setState(await api.guessClassic(state.sessionId, { animeId: Number(id) }));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Guess failed');
    }
  }

  const done = Boolean(state?.solved || state?.failed);
  const frames = state ? Array.from({ length: Math.max(state.frames, done && mode !== 'opening' && mode !== 'ending' ? 1 : 0) }, (_, index) => index) : [];
  const audio = mode === 'opening' || mode === 'ending';
  const title = MODES.find(([id]) => id === mode)?.[1] ?? 'Guess The Anime';

  return (
    <section className="classic-page">
      <header className="stage-head">
        <h1 className="page-title">{title}</h1>
        <div className="mode-switch">
          {(['daily', 'easy', 'hard'] as Variant[]).map((item) => (
            <button key={item} type="button" className={variant === item ? 'on' : ''} onClick={() => setVariant(item)}>
              {item}
            </button>
          ))}
        </div>
      </header>
      {error && <p className="warn">{error}</p>}
      {!state && !error && <div className="frames skeleton" data-testid="classic-stage" />}
      {state && (
        <>
          <h2 className="round-title">
            Round 1 <span className="chip">{variantLabel(variant)}</span>
          </h2>
          <div className={shake ? 'stage shake' : 'stage'} data-testid="classic-stage">
            {audio ? (
              state.hasAudio ? (
                <ClipPlayer
                  src={`/api/media/session/${state.sessionId}/audio`}
                  kind={state.mediaKind === 'video' ? 'video' : 'audio'}
                  clipSeconds={state.clipSeconds}
                  sessionKey={state.sessionId}
                />
              ) : (
                <div className="theme-player" data-testid="classic-audio">
                  <p className="player-label">This theme did not load.</p>
                  <button type="button" className="outlined" onClick={() => setRun((value) => value + 1)}>
                    Try another
                  </button>
                </div>
              )
            ) : (
              <div
                className={mode === 'character' ? 'frames cast' : 'frames'}
                style={{ ['--blur' as string]: `${done ? 0 : state.blur}px`, ['--zoom' as string]: String(done ? 1 : state.zoom) }}
              >
                {frames.length === 0 && <span className="img-fallback">Image failed to load</span>}
                {frames.map((index) => (
                  <RemoteImage
                    key={index}
                    src={`/api/media/session/${state.sessionId}/frame/${index}`}
                    alt=""
                    style={{ objectPosition: mode === 'character' ? '50% 18%' : `${state.focusX}% ${state.focusY}%` }}
                  />
                ))}
              </div>
            )}
          </div>
          <div className="clue-row" aria-label="Hints">
            {audio ? (
              <span className="clue on">{state.mediaKind === 'video' ? 'Video clip' : 'Audio only'}</span>
            ) : (
              <span className="clue on">{mode === 'character' ? 'Portrait' : 'Original screenshot'}</span>
            )}
            {mode === 'character' ? (
              <>
                <span className={state.hints.role ? 'clue on' : 'clue'}>{state.hints.role ? `Lead role: ${state.hints.role === 'MAIN' ? 'Yes' : 'Support'}` : 'Unlock role'}</span>
                <span className={state.hints.trait ? 'clue on' : 'clue'}>{state.hints.trait ? `Genres: ${state.hints.trait}` : 'Unlock genres'}</span>
                <span className={state.hints.year ? 'clue on' : 'clue'}>{state.hints.year ? `Year: ${state.hints.year}` : 'Unlock year'}</span>
                <span className={state.hints.studio ? 'clue on' : 'clue'}>{state.hints.studio ? `Studio: ${state.hints.studio}` : 'Unlock studio'}</span>
              </>
            ) : (
              <>
                <span className={state.hints.year ? 'clue on' : 'clue'}>{state.hints.year ? `Year: ${state.hints.year}` : 'Unlock year'}</span>
                <span className={state.hints.trait ? 'clue on' : 'clue'}>{state.hints.trait ? `Genres: ${state.hints.trait}` : 'Unlock genres'}</span>
                <span className={state.hints.studio ? 'clue on' : 'clue'}>{state.hints.studio ? `Studio: ${state.hints.studio}` : 'Unlock studio'}</span>
              </>
            )}
          </div>
          {state.tries.length > 0 && (
            <ul className="miss-list">
              {state.tries.map((guess) => (
                <li key={guess}>{guess}</li>
              ))}
            </ul>
          )}
          <p className="hint-note" data-testid="classic-hint">
            {state.note || (state.tries.length ? `${state.guesses} / ${state.limit}` : 'No hint yet.')}
          </p>
          <div className="pips" aria-label="Guesses">
            {Array.from({ length: state.limit }, (_, index) => (
              <i key={index} className={index < state.guesses ? 'used' : ''} />
            ))}
          </div>
          {done && state.answer && (
            <article className="result-card" data-testid="solved-banner">
              <RemoteImage src={state.answer.cover} alt="" />
              <div>
                <h2>{state.answer.characterName || state.answer.title}</h2>
                <p>
                  {state.answer.characterName ? `${state.answer.title} · ` : ''}
                  {state.solved ? `Solved in ${state.guesses}` : 'Revealed'}
                </p>
                <p className="score-pill">
                  <span>Score</span>
                  <strong>{state.solved ? Math.max(100, 600 - state.guesses * 80) : 0}</strong>
                </p>
                <p>{state.answer.synopsis}</p>
                <div className="row-actions">
                  <button
                    type="button"
                    className="outlined"
                    onClick={() =>
                      copyText(`Ascent Reel · ${mode} ${variant}\n${state.solved ? `Solved in ${state.guesses}` : 'Missed'}\n${state.answer?.title}`)
                    }
                  >
                    Copy result
                  </button>
                  <button type="button" className="solid" onClick={() => setRun((value) => value + 1)}>
                    Next round
                  </button>
                </div>
              </div>
            </article>
          )}
          <SearchBox
            kind="anime"
            placeholder="Type your answer here"
            disabled={done}
            onPick={(hit) => guess(hit.id)}
          />
          {!done && (
            <div className="row-actions">
              <button type="button" className="outlined" onClick={() => api.skipClassic(state.sessionId).then(setState).catch((reason: Error) => setError(reason.message))}>
                Skip
              </button>
              <button type="button" className="outlined" onClick={() => api.giveUpClassic(state.sessionId).then(setState).catch((reason: Error) => setError(reason.message))}>
                Give up
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
