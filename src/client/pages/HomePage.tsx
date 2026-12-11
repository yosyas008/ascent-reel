import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HealthState } from '../../shared/api';
import { api } from '../api';

const MODES = [
  { to: '/classic/screenshot', test: 'mode-screenshot', title: '... with a screenshot', copy: 'Guess the anime with a crisp frame that clears as you miss.', wide: true },
  { to: '/classic/character', test: 'mode-character', title: '... characters', copy: 'Guess characters with portraits.', wide: true },
  { to: '/classic/opening', test: 'mode-opening', title: '... with opening', copy: 'Guess the anime with the opening theme.', wide: false },
  { to: '/classic/ending', test: 'mode-ending', title: '... with ending', copy: 'Guess the anime with the ending theme.', wide: false },
  { to: '/anidle/daily', test: 'mode-anidle-daily', title: 'Anidle', copy: 'Guess the anime of the day. Year, score, genres, and tags narrow with every miss.', wide: false },
  { to: '/anidle/easy', test: 'mode-anidle-easy', title: 'Unlimited Easy', copy: 'Popular titles. The first clues arrive within five guesses.', wide: false },
  { to: '/anidle/hard', test: 'mode-anidle-hard', title: 'Unlimited Hard', copy: 'A deeper catalog. The first clue waits until guess 12.', wide: false },
  { to: '/krillion', test: 'mode-krillion', title: 'Krillion', copy: 'Seven prompts. Rarer answers climb higher. 30 seconds on the clock.', wide: false },
  { to: '/play', test: 'mode-multiplayer', title: 'Multiplayer', copy: 'Same mystery, live scoreboard, room code. No account.', wide: true },
];

export function HomePage() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.health().then(setHealth).catch((reason: Error) => setError(reason.message));
  }, []);

  return (
    <div className="home-grid">
      <section>
        <h1 className="page-title">Guess the anime</h1>
        <div className="mode-grid">
          {MODES.map((mode) => (
            <Link key={mode.to} to={mode.to} className={mode.wide ? 'mode-card wide' : 'mode-card'} data-testid={mode.test}>
              <h2>{mode.title}</h2>
              <p>{mode.copy}</p>
            </Link>
          ))}
        </div>
        <Link className="button outlined replay" to="/anidle/daily">
          Replay previous days
        </Link>
      </section>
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
            <Link to="/stats">Stats</Link>
          </li>
          <li>
            <Link to="/anidle/hard">Unlimited hard</Link>
          </li>
          <li>
            <Link to="/krillion">Daily ascent</Link>
          </li>
        </ul>
      </aside>
    </div>
  );
}
