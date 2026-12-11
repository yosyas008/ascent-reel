import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HealthState } from '../../shared/api';
import { api } from '../api';

const DAILY = [
  { to: '/anidle/daily', test: 'mode-anidle-daily', title: 'Daily Anidle', copy: 'One mystery anime for the UTC day. Narrow year, score, studio, genres, and tags.' },
  { to: '/classic/screenshot', test: 'mode-screenshot', title: 'Guess the Anime', copy: 'A recognizable frame that opens up, with year, genre, and studio hints.' },
  { to: '/classic/character', test: 'mode-character', title: 'Guess the Characters', copy: 'Name the anime from its cast. Another portrait unlocks on each miss.' },
];

const UNLIMITED = [
  { to: '/anidle/easy', test: 'mode-anidle-easy', title: 'Unlimited Easy', copy: 'Popular titles. The first clues arrive within five guesses.' },
  { to: '/anidle/hard', test: 'mode-anidle-hard', title: 'Unlimited Hard', copy: 'A deeper catalog. The first clue waits until guess 12.' },
  { to: '/classic/opening', test: 'mode-opening', title: 'Guess the Opening', copy: 'A short theme clip that grows from 2 seconds toward the full track.' },
  { to: '/classic/ending', test: 'mode-ending', title: 'Guess the Ending', copy: 'The same ear test for ending themes, with skip and give up.' },
];

export function HomePage() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.health().then(setHealth).catch((reason: Error) => setError(reason.message));
  }, []);

  return (
    <div className="home-grid">
      <div className="home-main">
        <header className="stage-head">
          <h1 className="page-title">Ascent Reel</h1>
          <p className="lede">Daily arcade, unlimited runs, a deep-sea rarity dive, and rooms for friends.</p>
        </header>
        <section>
          <h2 className="group-title">Daily arcade</h2>
          <div className="mode-grid cols-3">
            {DAILY.map((mode) => (
              <Link key={mode.to} to={mode.to} className="mode-card" data-testid={mode.test}>
                <h3>{mode.title}</h3>
                <p>{mode.copy}</p>
              </Link>
            ))}
          </div>
        </section>
        <section>
          <h2 className="group-title">Unlimited modes</h2>
          <div className="mode-grid">
            {UNLIMITED.map((mode) => (
              <Link key={mode.to} to={mode.to} className="mode-card" data-testid={mode.test}>
                <h3>{mode.title}</h3>
                <p>{mode.copy}</p>
              </Link>
            ))}
          </div>
        </section>
        <section>
          <h2 className="group-title">Dive and rooms</h2>
          <div className="mode-grid">
            <Link to="/krillion" className="mode-card" data-testid="mode-krillion">
              <h3>Krillion</h3>
              <p>Seven prompts, 25 seconds each. Rarer answers sink deeper, down to 7,000m.</p>
            </Link>
            <Link to="/play" className="mode-card" data-testid="mode-multiplayer">
              <h3>Multiplayer</h3>
              <p>Same modes, one room code, a live scoreboard. The host starts when everyone is in.</p>
            </Link>
          </div>
        </section>
      </div>
      <aside className="side-card">
        <h2 className="side-title">Catalog</h2>
        <p className="meta" data-testid="catalog-count">
          {error && <span className="warn">{error}</span>}
          {health && (
            <span>
              {health.anime} anime in the local catalog · {health.prompts} Krillion prompts · {health.openings} openings cached
            </span>
          )}
          {!health && !error && <span>Loading the catalog…</span>}
        </p>
        <ul className="side-links">
          <li>
            <Link to="/anidle/daily">Play daily Anidle</Link>
          </li>
          <li>
            <Link to="/krillion">Start the dive</Link>
          </li>
          <li>
            <Link to="/stats">Stats</Link>
          </li>
        </ul>
      </aside>
    </div>
  );
}
