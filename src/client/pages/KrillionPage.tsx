import { useEffect, useRef, useState } from 'react';
import type { KrillionScore, KrillionState } from '../../shared/api';
import { CATEGORIES, KRILLION_SECONDS, TIERS, ZONES } from '../../shared/krillion';
import { utcDate } from '../../shared/text';
import { api, copyText } from '../api';
import { KrillionPersonalReveal, TIER_COLOR } from '../components/KrillionReveal';
import { OceanDive } from '../components/OceanDive';
import { DiveMenu } from '../components/DiveMenu';
import { recordDaily } from '../stats';

const CLOCK = KRILLION_SECONDS;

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
  const [setup, setSetup] = useState({ mode: 'daily' as 'daily' | 'unlimited' | 'category', category: 'shonen', untimed: false });
  const [state, setState] = useState<KrillionState | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [echo, setEcho] = useState('');
  const [landed, setLanded] = useState<KrillionScore | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [beat, setBeat] = useState<'play' | 'fly' | 'sink' | 'verdict'>('play');
  const [sinkToken, setSinkToken] = useState(0);
  const [sinkPoints, setSinkPoints] = useState(0);
  const [cameraTarget, setCameraTarget] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const seconds = useSeconds(state?.deadline ?? null);
  const autoLocked = useRef('');
  const landedKey = useRef('');
  const locking = useRef(false);
  const lockTimer = useRef<number | null>(null);
  const sessionRef = useRef<string | null>(null);
  const overRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pending = useRef<KrillionScore | null>(null);
  const plan = useRef<'score' | 'miss' | null>(null);
  sessionRef.current = state?.sessionId ?? null;
  overRef.current = Boolean(state?.over);

  useEffect(() => {
    return () => {
      if (lockTimer.current) window.clearTimeout(lockTimer.current);
    };
  }, []);

  async function advance() {
    const id = sessionRef.current;
    if (!id || overRef.current || locking.current) return;
    if (lockTimer.current) {
      window.clearTimeout(lockTimer.current);
      lockTimer.current = null;
    }
    locking.current = true;
    try {
      const next = await api.lockKrillion(id);
      overRef.current = next.over;
      setLanded(null);
      setTimedOut(false);
      setBeat('play');
      pending.current = null;
      plan.current = null;
      setEcho('');
      setText('');
      setState(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not continue');
    } finally {
      locking.current = false;
    }
  }

  useEffect(() => {
    if (seconds === null || seconds > 0 || !state || state.over || landed) return;
    const key = `${state.sessionId}:${state.index}`;
    if (autoLocked.current === key) return;
    autoLocked.current = key;
    plan.current = 'miss';
    pending.current = null;
    setBeat('sink');
    setSinkPoints(0);
    setSinkToken((value) => value + 1);
  }, [seconds, state, landed]);

  useEffect(() => {
    if (!state?.last?.matched || !state.last.answer || state.over) return;
    const key = `${state.sessionId}:${state.tick}`;
    if (landedKey.current === key) return;
    landedKey.current = key;
    pending.current = state.last.answer;
    plan.current = 'score';
    setEcho('');
    setBeat('fly');
    if (lockTimer.current) window.clearTimeout(lockTimer.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    lockTimer.current = window.setTimeout(() => {
      setBeat('sink');
      setSinkPoints(state.last?.answer?.points ?? 0);
      setCameraTarget(state.totalMeters);
      setSinkToken((value) => value + 1);
    }, reduced ? 0 : 280);
  }, [state]);

  useEffect(() => {
    if (state?.mode === 'daily' && state.over) recordDaily('krillion', state.totalMeters > 0, state.totalMeters, utcDate());
  }, [state]);

  useEffect(() => {
    if (!state?.last || state.last.matched || state.last.reason === 'empty') return;
    setShake(true);
    const id = window.setTimeout(() => setShake(false), 450);
    return () => window.clearTimeout(id);
  }, [state?.tick]);

  useEffect(() => {
    if (!landed && !state?.over) inputRef.current?.focus();
  }, [state?.index, landed, state?.over]);

  async function start() {
    setError('');
    setEcho('');
    setLanded(null);
    setTimedOut(false);
    setBeat('play');
    setCameraTarget(0);
    setSinkToken(0);
    pending.current = null;
    plan.current = null;
    autoLocked.current = '';
    landedKey.current = '';
    try {
      setState(await api.startKrillion(setup));
      setText('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start');
    }
  }

  function onArrive() {
    if (plan.current === 'score' && pending.current) {
      setLanded(pending.current);
      setBeat('verdict');
      plan.current = null;
      lockTimer.current = window.setTimeout(() => void advance(), 2200);
    } else if (plan.current === 'miss') {
      setTimedOut(true);
      setBeat('verdict');
      plan.current = null;
      lockTimer.current = window.setTimeout(() => void advance(), 1500);
    }
  }

  async function submit(value = text) {
    if (!state || state.over || landed || beat !== 'play') return;
    const guess = value.trim();
    if (!guess) return;
    try {
      const next = await api.submitKrillion(state.sessionId, guess);
      setState(next);
      setError('');
      if (!next.last?.matched) {
        setEcho(guess);
        inputRef.current?.focus();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Submit failed');
    }
  }

  const zone = state ? ZONES.find((item) => item.id === state.zone.id) ?? ZONES[0] : ZONES[0];
  const meters = state?.totalMeters ?? 0;
  const hot = seconds !== null && seconds <= 6;
  const fuse = seconds === null ? 100 : Math.max(0, Math.min(100, (seconds / CLOCK) * 100));
  const score = Math.round(meters / 10);
  const tier = landed ? TIERS.find((item) => item.id === landed.tier) : null;

  return (
    <section
      className={`ds-root ${landed ? 'ds-diving' : ''} ${hot ? 'ds-hot' : ''}`}
      data-phase={state?.over ? 'results' : landed || timedOut ? 'feedback' : state ? 'answering' : 'intro'}
      data-zone={zone.id}
    >
      <div className={`ds-edge ${hot ? 'danger' : ''}`} aria-hidden="true" />
      {!(state && !state.over) && (
        <div className="ds-sea" aria-hidden="true">
          <div className="ds-waterline" />
          {!state && (
            <div className="ds-boat">
              <i />
            </div>
          )}
        </div>
      )}
      {state && !state.over && (
        <OceanDive
          targetDepth={cameraTarget}
          points={sinkPoints}
          sinkToken={sinkToken}
          verdict={beat === 'verdict'}
          onArrive={onArrive}
        />
      )}
      <button type="button" className="ds-menu" onClick={() => setMenuOpen(true)}>
        Menu
      </button>
      <DiveMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      {state && (
        <header className="ds-hud">
          <div className="ds-pod">
            <span className="label">Zone</span>
            <strong className="ds-score-num">{zone.label}</strong>
          </div>
          <div className="ds-progress">
            <div className="ds-dots" aria-label="Prompts">
              {Array.from({ length: state.total }, (_, index) => {
                const cls = index < state.index ? 'done' : index === state.index && !state.over ? 'cur' : '';
                return <i key={index} className={cls} />;
              })}
            </div>
            <p className="ds-prompt-count">
              Prompt {Math.min(state.index + 1, state.total)} of {state.total}
            </p>
          </div>
          <div className="ds-pod score">
            <span className="label">Score</span>
            <strong className="ds-score-num">{score}</strong>
          </div>
        </header>
      )}
      <div className="ds-stage">
        {!state && (
          <div className="ds-intro">
            <h1 className="ds-title">
              {'Anillion'.split('').map((letter, index) => (
                <span key={letter + index} style={{ animationDelay: `${index * 0.12}s` }}>
                  {letter}
                </span>
              ))}
            </h1>
            <p className="ds-tagline">The daily dive</p>
            <p className="ds-subline">7 prompts · 25 seconds each · rarer answers sink deeper</p>
            <div className="ds-modes">
              {(['daily', 'unlimited', 'category'] as const).map((mode) => (
                <button key={mode} type="button" className={setup.mode === mode ? 'on' : ''} onClick={() => setSetup({ ...setup, mode })}>
                  {mode === 'daily' ? 'Daily dive' : mode === 'unlimited' ? 'Unlimited' : 'Category'}
                </button>
              ))}
            </div>
            {setup.mode === 'category' && (
              <div className="ds-modes wrap">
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
            <label className="ds-check">
              <input
                data-testid="untimed-toggle"
                type="checkbox"
                checked={setup.untimed}
                onChange={(event) => setSetup({ ...setup, untimed: event.target.checked })}
              />
              Take your time
            </label>
            <button type="button" className="ds-begin-btn" onClick={start}>
              Start the dive
            </button>
            <ul className="tiers" data-testid="tier-legend">
              {TIERS.map((item) => (
                <li key={item.id} style={{ color: TIER_COLOR[item.id] }}>
                  <strong>{item.label}</strong>
                  <span>
                    {item.min * 10}–{item.max * 10}m
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <p className="warn ds-warn">{error}</p>}
        {state && !state.over && beat === 'verdict' && (landed || timedOut) && (
          <KrillionPersonalReveal
            tierId={landed?.tier ?? 'miss'}
            tierLabel={landed ? landed.tierLabel : 'No catch'}
            answer={landed?.name ?? null}
            points={landed?.points ?? 0}
            meters={landed?.meters ?? 0}
            blurb={tier?.blurb || 'The clock ran out before an answer caught.'}
            action={
              <button type="button" className="kr-next" onClick={() => void advance()}>
                Descend
              </button>
            }
          />
        )}
        {state && !state.over && state.prompt && (beat === 'play' || beat === 'fly') && (
          <form
            key={state.prompt.id}
            className={`${shake ? 'ds-card shake' : 'ds-card'}${beat === 'fly' ? ' ds-card-out' : ''}`}
            data-testid="shake"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <p className="rnd">
              Prompt {Math.min(state.index + 1, state.total)} of {state.total} · {state.prompt.categoryLabel}
            </p>
            <h2 className="prompt" data-testid="krillion-prompt">
              {state.prompt.prompt}
            </h2>
            <p className="hint">▼ rarer answers sink deeper ▼</p>
            <details>
              <summary>Spoiler-free hint</summary>
              <p>{state.prompt.hint}</p>
            </details>
          </form>
        )}
        {state?.over && (
          <article className="ds-results" data-testid="solved-banner">
            <h2>
              {state.zone.label} · {state.totalMeters.toLocaleString()}m
            </h2>
            <p>{state.zone.blurb}</p>
            <ul className="results">
              {state.results.map((result, index) => (
                <li key={`${result.prompt}-${index}`}>
                  <strong>{result.name || 'No answer'}</strong>
                  <span>
                    {result.meters}m {result.tierLabel ? `· ${result.tierLabel}` : ''}
                  </span>
                  <p>{result.prompt}</p>
                </li>
              ))}
            </ul>
            <div className="ds-modes">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    `Ascent Reel · Anillion ${state.mode}\n${state.totalMeters}m · ${state.zone.label}\n${state.results
                      .map((result) => result.tierLabel || '—')
                      .join(', ')}`,
                  )
                }
              >
                Copy result
              </button>
              <button type="button" className="ds-begin-btn" onClick={() => setState(null)}>
                Dive again
              </button>
            </div>
          </article>
        )}
      </div>
      {state && !state.over && !landed && !timedOut && (
        <form
          className="ds-dock"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {echo && (
            <p className="ds-echo" data-testid="krillion-echo">
              “{echo}”: no echo. try again
            </p>
          )}
          {state.last?.suggestions && state.last.suggestions.length > 0 && !state.last.matched && (
            <div className="suggestions">
              {state.last.suggestions.map((name) => (
                <button key={name} type="button" data-testid="suggestion" onClick={() => void submit(name)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <div className={`ds-dock-inner ${hot ? 'hot' : ''}`}>
            <div className={`ds-sonar ${hot ? 'hot' : ''}`} data-testid="krillion-timer">
              <span className="ds-time-digits">{state.deadline ? Math.min(CLOCK, Math.ceil(seconds ?? 0)) : '∞'}</span>
            </div>
            <div className="ds-input-wrap">
              <input
                ref={inputRef}
                data-testid="krillion-input"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="type one answer…"
                autoFocus
                autoComplete="off"
              />
              <span className="ds-fuse" aria-hidden="true">
                <span className="ds-fuse-fill" style={{ transform: `scaleX(${fuse / 100})` }} />
              </span>
            </div>
            <button data-testid="krillion-submit" className="ds-dive-btn" type="submit">
              Dive
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
