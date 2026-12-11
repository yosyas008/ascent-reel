import { useEffect, useRef, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import type { ClassicState } from '../../shared/api';
import { utcDate } from '../../shared/text';
import { api, copyText } from '../api';
import { SearchBox } from '../components/SearchBox';
import { recordDaily } from '../stats';

const MODES = [
  ['screenshot', 'Screenshot'],
  ['character', 'Character'],
  ['opening', 'Opening'],
  ['ending', 'Ending'],
] as const;

type Mode = (typeof MODES)[number][0];
type Variant = 'daily' | 'easy' | 'hard';

function isMode(value: string | undefined): value is Mode {
  return MODES.some(([mode]) => mode === value);
}

export function ClassicPage() {
  const params = useParams();
  const mode: Mode = isMode(params.mode) ? params.mode : 'screenshot';
  const [variant, setVariant] = useState<Variant>('daily');
  const [state, setState] = useState<ClassicState | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const media = useRef<HTMLVideoElement>(null);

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
    const onTime = () => {
      if (state.clipSeconds && node.currentTime >= state.clipSeconds) node.pause();
    };
    node.addEventListener('timeupdate', onTime);
    return () => node.removeEventListener('timeupdate', onTime);
  }, [state?.clipSeconds, state?.sessionId]);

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
  const frames = state ? Array.from({ length: Math.max(state.frames, done ? 1 : 0) }, (_, index) => index) : [];

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="kicker">Classic</p>
          <h1>{MODES.find(([id]) => id === mode)?.[1]}</h1>
          <p className="lede">
            {mode === 'character'
              ? 'Name the person. Hints move from role, to the kind of series, to the title.'
              : mode === 'screenshot'
                ? 'The frame starts tight and blurred, then gives you more of the picture.'
                : 'Audio only. Wrong guesses lengthen the clip. If the vault is quiet, the round says so.'}
          </p>
        </div>
        <div className="segmented">
          {MODES.map(([id, label]) => (
            <NavLink key={id} to={`/classic/${id}`} data-testid={`mode-${id}`}>
              {label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="segmented slim">
        {(['daily', 'easy', 'hard'] as Variant[]).map((item) => (
          <button key={item} type="button" className={variant === item ? 'on' : ''} onClick={() => setVariant(item)}>
            {item}
          </button>
        ))}
      </div>
      {error && <p className="warn">{error}</p>}
      {state && (
        <>
          <div className="stage" data-testid="classic-stage">
            {mode === 'opening' || mode === 'ending' ? (
              <div className="audio-only" data-testid="classic-audio">
                <p>{state.hasAudio ? `Clip ${state.clipSeconds}s` : 'This theme did not load.'}</p>
                {state.hasAudio && (
                  <video
                    key={state.sessionId}
                    ref={media}
                    src={`/api/media/session/${state.sessionId}/audio`}
                    playsInline
                    onPlay={(event) => {
                      if (event.currentTarget.currentTime >= state.clipSeconds) event.currentTarget.currentTime = 0;
                    }}
                  />
                )}
                <button
                  type="button"
                  className="solid"
                  onClick={() => {
                    const node = media.current;
                    if (!node) return;
                    if (node.currentTime >= state.clipSeconds) node.currentTime = 0;
                    void node.play();
                  }}
                >
                  Play theme
                </button>
                {!state.hasAudio && (
                  <button type="button" onClick={() => setRun((value) => value + 1)}>
                    Try another
                  </button>
                )}
              </div>
            ) : (
              <div className="frames" style={{ ['--blur' as string]: `${done ? 0 : state.blur}px`, ['--zoom' as string]: String(done ? 1 : state.zoom) }}>
                {frames.map((index) => (
                  <img
                    key={index}
                    src={`/api/media/session/${state.sessionId}/frame/${index}`}
                    alt=""
                    style={{ objectPosition: `${state.focusX}% ${state.focusY}%` }}
                  />
                ))}
              </div>
            )}
            <div className="pips" aria-label="Guesses">
              {Array.from({ length: state.limit }, (_, index) => (
                <i key={index} className={index < state.guesses ? 'used' : ''} />
              ))}
            </div>
          </div>
          <p className="hint-note" data-testid="classic-hint">
            {[state.hints.role && `Role: ${state.hints.role === 'MAIN' ? 'Lead' : 'Support'}`, state.hints.trait, state.hints.series && `Series: ${state.hints.series}`, state.hints.year && `Year: ${state.hints.year}`, state.hints.studio && `Studio: ${state.hints.studio}`, state.note]
              .filter(Boolean)
              .join(' · ') || 'No hint yet.'}
          </p>
          {done && state.answer && (
            <article className="reveal" data-testid="solved-banner">
              <div>
                <h2>{state.answer.characterName || state.answer.title}</h2>
                <p>
                  {state.answer.characterName ? `${state.answer.title} · ` : ''}
                  {state.solved ? `Solved in ${state.guesses}` : 'Revealed'}
                </p>
                <p>{state.answer.synopsis}</p>
                <button
                  type="button"
                  onClick={() =>
                    copyText(`Ascent Reel · ${mode} ${variant}\n${state.solved ? `Solved in ${state.guesses}` : 'Missed'}\n${state.answer?.title}`)
                  }
                >
                  Copy result
                </button>
                <button type="button" className="solid" onClick={() => setRun((value) => value + 1)}>
                  New round
                </button>
              </div>
            </article>
          )}
          <div className="search-dock">
            <SearchBox
              kind={mode === 'character' ? 'character' : 'anime'}
              placeholder={mode === 'character' ? 'Character name' : 'Anime title, romaji, or abbreviation'}
              disabled={done}
              onPick={(hit) => guess(hit.id, hit.kind)}
            />
          </div>
        </>
      )}
    </section>
  );
}
