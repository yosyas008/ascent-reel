import { useEffect, useRef, useState, type RefObject } from 'react';
import { useParams } from 'react-router-dom';
import type { ClassicState } from '../../shared/api';
import { utcDate } from '../../shared/text';
import { api, copyText } from '../api';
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
  const media = useRef<HTMLMediaElement>(null);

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
    if (!state || variant !== 'daily') return;
    if (state.solved) recordDaily('classic', true, state.guesses, utcDate());
    if (state.failed) recordDaily('classic', false, 0, utcDate());
  }, [state, variant]);

  useEffect(() => {
    const node = media.current;
    if (!node || !state) return;
    const clamp = () => {
      if (state.clipSeconds && node.currentTime >= state.clipSeconds) {
        node.pause();
        if (node.currentTime > state.clipSeconds) node.currentTime = state.clipSeconds;
      }
    };
    node.addEventListener('timeupdate', clamp);
    node.addEventListener('seeked', clamp);
    return () => {
      node.removeEventListener('timeupdate', clamp);
      node.removeEventListener('seeked', clamp);
    };
  }, [state?.clipSeconds, state?.sessionId, state?.mediaKind]);

  async function guess(id: string, kind: 'anime' | 'character') {
    if (!state) return;
    try {
      setState(await api.guessClassic(state.sessionId, kind === 'character' ? { characterId: Number(id) } : { animeId: Number(id) }));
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
          <div className="stage" data-testid="classic-stage">
            {audio ? (
              <div className="theme-player" data-testid="classic-audio">
                <p className="player-label">
                  {state.hasAudio ? (state.mediaKind === 'video' ? `Video clip · ${state.clipSeconds}s` : `Audio only · ${state.clipSeconds}s`) : 'This theme did not load.'}
                </p>
                {state.hasAudio &&
                  (state.mediaKind === 'video' ? (
                    <video
                      key={state.sessionId}
                      ref={media as RefObject<HTMLVideoElement>}
                      src={`/api/media/session/${state.sessionId}/audio`}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  ) : (
                    <audio
                      key={state.sessionId}
                      ref={media as RefObject<HTMLAudioElement>}
                      src={`/api/media/session/${state.sessionId}/audio`}
                      controls
                      preload="metadata"
                    />
                  ))}
                {!state.hasAudio && (
                  <button type="button" className="outlined" onClick={() => setRun((value) => value + 1)}>
                    Try another
                  </button>
                )}
              </div>
            ) : (
              <div
                className={mode === 'character' ? 'frames portrait' : 'frames'}
                style={{ ['--blur' as string]: `${done ? 0 : state.blur}px`, ['--zoom' as string]: String(done ? 1 : state.zoom) }}
              >
                {frames.length === 0 && <span className="img-fallback">Image failed to load</span>}
                {frames.map((index) => (
                  <RemoteImage
                    key={index}
                    src={`/api/media/session/${state.sessionId}/frame/${index}`}
                    alt=""
                    style={{ objectPosition: `${state.focusX}% ${state.focusY}%` }}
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
                <span className={state.hints.role ? 'clue on' : 'clue'}>{state.hints.role ? `Role: ${state.hints.role === 'MAIN' ? 'Lead' : 'Support'}` : 'Unlock role'}</span>
                <span className={state.hints.trait ? 'clue on' : 'clue'}>{state.hints.trait || 'Unlock trait'}</span>
                <span className={state.hints.series ? 'clue on' : 'clue'}>{state.hints.series ? `Series: ${state.hints.series}` : 'Unlock series'}</span>
              </>
            ) : (
              <>
                <span className={state.hints.year ? 'clue on' : 'clue'}>{state.hints.year ? `Year: ${state.hints.year}` : 'Unlock year'}</span>
                <span className={state.hints.studio ? 'clue on' : 'clue'}>{state.hints.studio ? `Studio: ${state.hints.studio}` : 'Unlock studio'}</span>
              </>
            )}
          </div>
          <p className="hint-note" data-testid="classic-hint">
            {[state.note, state.tries.length ? `Tried: ${state.tries.join(', ')}` : null].filter(Boolean).join(' · ') || 'No hint yet.'}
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
            kind={mode === 'character' ? 'character' : 'anime'}
            placeholder="Type your answer here"
            disabled={done}
            onPick={(hit) => guess(hit.id, hit.kind)}
          />
        </>
      )}
    </section>
  );
}
