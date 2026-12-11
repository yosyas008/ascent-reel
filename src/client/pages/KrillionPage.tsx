import { useEffect, useRef, useState } from 'react';
import type { KrillionState } from '../../shared/api';
import { CATEGORIES, TIERS, ZONES } from '../../shared/krillion';
import { utcDate } from '../../shared/text';
import { api, copyText } from '../api';
import { recordDaily } from '../stats';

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

export function KrillionPage() {
  const [setup, setSetup] = useState({ mode: 'daily', category: 'shonen', untimed: false });
  const [state, setState] = useState<KrillionState | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const seconds = useSeconds(state?.deadline ?? null);
  const autoLocked = useRef('');

  useEffect(() => {
    if (seconds === null || seconds > 0 || !state || state.over) return;
    const key = `${state.sessionId}:${state.index}`;
    if (autoLocked.current === key) return;
    autoLocked.current = key;
    api.lockKrillion(state.sessionId).then(setState).catch((reason: Error) => setError(reason.message));
  }, [seconds, state]);

  useEffect(() => {
    if (state?.mode === 'daily' && state.over) recordDaily('krillion', state.totalMeters > 0, state.totalMeters, utcDate());
  }, [state]);

  useEffect(() => {
    if (!state?.last || state.last.matched || state.last.reason === 'empty') return;
    setShake(true);
    const id = window.setTimeout(() => setShake(false), 450);
    return () => window.clearTimeout(id);
  }, [state?.tick]);

  async function start() {
    setError('');
    try {
      setState(await api.startKrillion(setup));
      setText('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start');
    }
  }

  async function submit(value = text) {
    if (!state || state.over) return;
    try {
      const next = await api.submitKrillion(state.sessionId, value);
      setState(next);
      if (next.last?.matched) setText('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Submit failed');
    }
  }

  const zone = state ? ZONES.find((item) => item.id === state.zone.id) : ZONES[0];
  const climb = state ? Math.min(100, (state.totalMeters / 7000) * 100) : 0;

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="kicker">Krillion</p>
          <h1>Rare-answer ascent</h1>
          <p className="lede">A mainstream pick barely leaves base camp. The answer almost nobody says is the one that climbs.</p>
        </div>
      </div>
      {!state && (
        <div className="setup">
          <div className="segmented">
            {(['daily', 'unlimited', 'category'] as const).map((mode) => (
              <button key={mode} type="button" className={setup.mode === mode ? 'on' : ''} onClick={() => setSetup({ ...setup, mode })}>
                {mode === 'daily' ? 'Daily ascent' : mode === 'unlimited' ? 'Unlimited' : 'Category'}
              </button>
            ))}
          </div>
          {setup.mode === 'category' && (
            <div className="chips">
              {CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={setup.category === category.id ? 'on' : ''}
                  onClick={() => setSetup({ ...setup, category: category.id })}
                >
                  {category.label}
                </button>
              ))}
            </div>
          )}
          <label className="check">
            <input
              data-testid="untimed-toggle"
              type="checkbox"
              checked={setup.untimed}
              onChange={(event) => setSetup({ ...setup, untimed: event.target.checked })}
            />
            Take your time
          </label>
          <button type="button" className="solid" onClick={start}>
            Start the climb
          </button>
        </div>
      )}
      {error && <p className="warn">{error}</p>}
      {state && (
        <div className="krillion">
          <aside className="meter">
            <div className="mountain" aria-hidden="true">
              <div style={{ height: `${climb}%` }} />
            </div>
            <p data-testid="krillion-meters">
              <strong>{state.totalMeters.toLocaleString()}m</strong>
              <span>{zone?.label}</span>
            </p>
            <ol>
              {ZONES.map((item) => (
                <li key={item.id} className={state.totalMeters >= item.min ? 'on' : ''}>
                  {item.label}
                  <small>{item.min.toLocaleString()}m</small>
                </li>
              ))}
            </ol>
          </aside>
          <div>
            {!state.over && state.prompt && (
              <form
                className={shake ? 'prompt-card shake' : 'prompt-card'}
                data-testid="shake"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                <p className="kicker">
                  Prompt {Math.min(state.index + 1, state.total)} / {state.total} · {state.prompt.categoryLabel}
                </p>
                <h2 data-testid="krillion-prompt">{state.prompt.prompt}</h2>
                <details>
                  <summary>Non-spoiler hint</summary>
                  <p>{state.prompt.hint}</p>
                </details>
                <div className="answer-row">
                  <input
                    data-testid="krillion-input"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    placeholder="English, romaji, or a near miss"
                    autoFocus
                  />
                  <button data-testid="krillion-submit" className="solid" type="submit">
                    Climb
                  </button>
                </div>
                {state.deadline && (
                  <p className="timer" data-testid="krillion-timer">
                    {Math.ceil(seconds ?? 0)}s left · wrong answers stay in the clock
                  </p>
                )}
                {state.best && (
                  <p className="best">
                    Locked candidate: {state.best.name} · {state.best.tierLabel} · +{state.best.meters}m
                  </p>
                )}
                {state.last?.suggestions && state.last.suggestions.length > 0 && !state.last.matched && (
                  <div className="suggestions">
                    Did you mean
                    {state.last.suggestions.map((name) => (
                      <button key={name} type="button" data-testid="suggestion" onClick={() => submit(name)}>
                        {name}
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" className="ghost" onClick={() => api.lockKrillion(state.sessionId).then(setState)}>
                  Lock in and continue
                </button>
              </form>
            )}
            {state.results.length > 0 && (
              <ul className="results">
                {state.results.map((result, index) => (
                  <li key={`${result.prompt}-${index}`}>
                    <div>
                      <strong>{result.name || 'No answer'}</strong>
                      <span>
                        {result.meters}m {result.tierLabel ? `· ${result.tierLabel}` : ''}
                      </span>
                    </div>
                    <p>{result.prompt}</p>
                    {result.rarer.length > 0 && <small>Rarer paths: {result.rarer.map((item) => item.name).join(', ')}</small>}
                  </li>
                ))}
              </ul>
            )}
            {state.over && (
              <article className="reveal" data-testid="solved-banner">
                <div>
                  <h2>
                    {state.zone.label} · {state.totalMeters.toLocaleString()}m
                  </h2>
                  <p>{state.zone.blurb}</p>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `Ascent Reel · Krillion ${state.mode}\n${state.totalMeters}m · ${state.zone.label}\n${state.results
                          .map((result) => result.tierLabel || '—')
                          .join(', ')}`,
                      )
                    }
                  >
                    Copy result
                  </button>
                  <button type="button" className="solid" onClick={() => setState(null)}>
                    Climb again
                  </button>
                </div>
              </article>
            )}
            <ul className="tiers" data-testid="tier-legend">
              {TIERS.map((tier) => (
                <li key={tier.id}>
                  <strong>{tier.label}</strong>
                  <span>
                    {tier.min * 10}–{tier.max * 10}m
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
