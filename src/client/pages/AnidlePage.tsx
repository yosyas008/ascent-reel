import { useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import type { AnidleState } from '../../shared/api';
import type { AnidleMode } from '../../shared/types';
import { utcDate } from '../../shared/text';
import { api, copyText } from '../api';
import { AnidleBoard } from '../components/AnidleBoard';
import { RemoteImage } from '../components/RemoteImage';
import { SearchBox } from '../components/SearchBox';
import { recordDaily } from '../stats';

function isMode(value: string | undefined): value is AnidleMode {
  return value === 'daily' || value === 'easy' || value === 'hard';
}

function shareText(state: AnidleState): string {
  const rows = state.rows
    .map((row) => {
      const cells = [row.year, row.season, row.episodes, row.score, row.studios, row.genres, row.tags];
      return cells
        .map((cell) => (cell.status === 'exact' ? '🟩' : cell.status === 'partial' ? '🟨' : cell.status === 'higher' ? '🔼' : cell.status === 'lower' ? '🔽' : '⬛'))
        .join('');
    })
    .join('\n');
  const headline = state.solved ? `Solved in ${state.guesses}` : 'Did not solve';
  return `Ascent Reel · Anidle ${state.mode}\n${headline}\n${rows}`;
}

const TITLES: Record<AnidleMode, string> = {
  daily: 'Daily',
  easy: 'Unlimited Easy',
  hard: 'Unlimited Hard Mode',
};

export function AnidlePage() {
  const params = useParams();
  const mode: AnidleMode = isMode(params.mode) ? params.mode : 'daily';
  const [state, setState] = useState<AnidleState | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [run, setRun] = useState(0);

  useEffect(() => {
    let cancel = false;
    setState(null);
    setError('');
    api
      .startAnidle(mode)
      .then((next) => {
        if (!cancel) setState(next);
      })
      .catch((reason: Error) => {
        if (!cancel) setError(reason.message);
      });
    return () => {
      cancel = true;
    };
  }, [mode, run]);

  useEffect(() => {
    if (!state || mode !== 'daily') return;
    if (state.solved) recordDaily('anidle', true, state.guesses, utcDate());
    if (state.gaveUp) recordDaily('anidle', false, 0, utcDate());
  }, [state, mode]);

  async function guess(id: string) {
    if (!state) return;
    try {
      setState(await api.guessAnidle(state.sessionId, Number(id)));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Guess failed');
    }
  }

  const done = Boolean(state?.solved || state?.gaveUp);
  const heading = !state || state.guesses === 0 ? 'Enter a first guess to start' : `Guess ${state.guesses}${done ? '' : ''}`;

  return (
    <section className="anidle-page">
      <header className="stage-head">
        <h1 className="page-title">Anidle</h1>
        <p className="mode-kicker">{TITLES[mode]}</p>
        <div className="mode-switch" data-testid="anidle-mode">
          <NavLink to="/anidle/daily">Daily</NavLink>
          <NavLink to="/anidle/easy">Easy</NavLink>
          <NavLink to="/anidle/hard">Hard</NavLink>
        </div>
      </header>
      {error && <p className="warn">{error}</p>}
      {!state && !error && <p className="hint-note">Loading the mystery…</p>}
      {state && (
        <>
          <h2 className="round-title">{heading}</h2>
          <p className="hint-note" data-testid="hint-note">
            {state.hints.tags.length > 0 && <span>Tags: {state.hints.tags.join(', ')}. </span>}
            {state.hints.synopsis && <span>{state.hints.synopsis} </span>}
            <span>{state.blurb}</span>
          </p>
          <AnidleBoard
            ranges={state.ranges}
            seasons={state.seasonsLeft}
            known={state.known}
            rows={state.rows}
            coverUrl={state.hints.showCover || done ? `/api/media/session/${state.sessionId}/cover` : null}
          />
          {done && state.answer && (
            <article className="result-card" data-testid="solved-banner">
              <RemoteImage src={state.answer.cover} alt="" />
              <div>
                <h2>{state.solved ? state.answer.title : `The answer was ${state.answer.title}`}</h2>
                <p>
                  {state.answer.year} · {state.answer.season} · {state.answer.episodes} eps · score {state.answer.score}
                </p>
                <p>{state.answer.synopsis}</p>
                <div className="row-actions">
                  <button type="button" className="outlined" onClick={() => copyText(shareText(state)).then(() => setNote('Copied'))}>
                    Copy result
                  </button>
                  {mode !== 'daily' && (
                    <button type="button" className="solid" onClick={() => setRun((value) => value + 1)}>
                      New run
                    </button>
                  )}
                  {note && <span>{note}</span>}
                </div>
              </div>
            </article>
          )}
          <SearchBox kind="anidle" placeholder="Type your answer here" disabled={done || !state} onPick={(hit) => guess(hit.id)} />
          {!done && (
            <button
              type="button"
              className="outlined give-up"
              onClick={() => state && api.giveUpAnidle(state.sessionId).then(setState).catch((reason: Error) => setError(reason.message))}
            >
              Give up
            </button>
          )}
        </>
      )}
    </section>
  );
}
