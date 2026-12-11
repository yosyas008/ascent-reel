import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HealthState } from '../../shared/api';
import { api } from '../api';

const CARDS = [
  { to: '/anidle/daily', test: 'mode-anidle-daily', title: 'Daily Animedle', tag: 'Daily', tone: 'blue', copy: 'One mystery anime for the UTC day. Narrow year, score, studio, genres, and tags.' },
  { to: '/classic/screenshot', test: 'mode-screenshot', title: 'Guess the Anime', tag: 'Daily', tone: 'cyan', copy: 'A frame that clears with every miss, plus year, genre, and studio hints.' },
  { to: '/classic/character', test: 'mode-character', title: 'Guess the Characters', tag: 'Daily', tone: 'indigo', copy: 'Name the anime from its cast. Another portrait unlocks on each miss.' },
  { to: '/anidle/easy', test: 'mode-anidle-easy', title: 'Animedle Easy', tag: 'Unlimited', tone: 'blue', copy: 'Popular titles. The first clues arrive within five guesses.' },
  { to: '/anidle/hard', test: 'mode-anidle-hard', title: 'Animedle Hard', tag: 'Unlimited', tone: 'indigo', copy: 'A deeper catalog. The first clue waits until guess 12.' },
  { to: '/classic/opening', test: 'mode-opening', title: 'Guess the Opening', tag: 'Unlimited', tone: 'cyan', copy: 'A theme clip that grows from 2 seconds toward the full track.' },
  { to: '/classic/ending', test: 'mode-ending', title: 'Guess the Ending', tag: 'Unlimited', tone: 'blue', copy: 'The same ear test for ending themes, with skip and give up.' },
  { to: '/krillion', test: 'mode-krillion', title: 'Anillion', tag: 'Dive', tone: 'cyan', copy: 'Seven prompts, 25 seconds each. Rarer answers sink deeper, down to 7,000m.' },
  { to: '/play', test: 'mode-multiplayer', title: 'Party', tag: 'Party', tone: 'indigo', copy: 'Same modes, one room code, a live scoreboard. The host starts when everyone is in.' },
];

export function HomePage() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.health().then(setHealth).catch((reason: Error) => setError(reason.message));
  }, []);

  return (
    <div className="hub">
      <header className="hub-hero">
        <p className="kicker">Anime arcade</p>
        <h1 className="page-title">Ascent Reel</h1>
        <p className="lede">Daily deductions, unlimited rounds, and a deep-sea rarity dive you can play with friends.</p>
        <div className="hub-pills" data-testid="catalog-count">
          {error && <span className="warn">{error}</span>}
          {!health && !error && <span className="hub-pill">Loading the catalog…</span>}
          {health && (
            <>
              <span className="hub-pill">{health.anime.toLocaleString()} anime</span>
              <span className="hub-pill">{health.prompts} Anillion prompts</span>
              <span className="hub-pill">{health.openings} openings cached</span>
            </>
          )}
        </div>
      </header>
      <div className="hub-grid">
        {CARDS.map((card) => (
          <Link key={card.to} to={card.to} className={`hub-card tone-${card.tone}`} data-testid={card.test}>
            <span className="hub-badge" aria-hidden="true" />
            <span className="hub-tag">{card.tag}</span>
            <h2>{card.title}</h2>
            <p>{card.copy}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
