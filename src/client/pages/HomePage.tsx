import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HealthState } from '../../shared/api';
import { api } from '../api';

const MODES = [
  { to: '/anidle/daily', test: 'mode-anidle-daily', kicker: 'Daily', title: 'Anidle', copy: 'One mystery anime for the whole UTC day. Narrow year, score, studio, genre, and tags.' },
  { to: '/anidle/easy', test: 'mode-anidle-easy', kicker: 'Unlimited', title: 'Anidle Easy', copy: 'Popular titles, full columns, and hints that open after a few guesses.' },
  { to: '/anidle/hard', test: 'mode-anidle-hard', kicker: 'Unlimited', title: 'Anidle Hard', copy: 'A deeper catalog. The first clue waits until guess 12.' },
  { to: '/classic/screenshot', test: 'mode-screenshot', kicker: 'Classic', title: 'Screenshot', copy: 'A blurred, cropped still that clears a little with every miss.' },
  { to: '/classic/character', test: 'mode-character', kicker: 'Classic', title: 'Character', copy: 'Name the face. Role, trait, and series unlock as you miss.' },
  { to: '/classic/opening', test: 'mode-opening', kicker: 'Classic', title: 'Opening', copy: 'Audio only. The clip grows when the title is wrong.' },
  { to: '/classic/ending', test: 'mode-ending', kicker: 'Classic', title: 'Ending', copy: 'Same ear test, ending themes. Skip cleanly if a track is missing.' },
  { to: '/krillion', test: 'mode-krillion', kicker: 'Ascent', title: 'Krillion', copy: 'Rare-answer trivia. Obscure picks climb higher. Seven prompts, 7,000m ceiling.' },
  { to: '/play', test: 'mode-multiplayer', kicker: 'Live', title: 'Multiplayer', copy: 'Room code, no login. Same mystery, live scores, rematch.' },
];

export function HomePage() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.health().then(setHealth).catch((reason: Error) => setError(reason.message));
  }, []);

  return (
    <div>
      <section className="hero">
        <p className="kicker">Anime arcade</p>
        <h1>Name the frame. Climb the rare answer.</h1>
        <p className="lede">
          Deduce a mystery series the way a word game narrows a word, guess stills and themes, then score the answer nobody else reaches.
        </p>
        <div className="hero-actions">
          <Link className="button solid" to="/anidle/daily">
            Play daily Anidle
          </Link>
          <Link className="button" to="/krillion">
            Daily ascent
          </Link>
        </div>
        <p className="meta" data-testid="catalog-count">
          {error && <span className="warn">{error}</span>}
          {health && (
            <span>
              {health.anime} anime in the local catalog · {health.prompts} Krillion prompts · {health.openings} openings cached
            </span>
          )}
        </p>
      </section>
      <section className="mode-grid">
        {MODES.map((mode) => (
          <Link key={mode.to} to={mode.to} className="mode-card" data-testid={mode.test}>
            <span>{mode.kicker}</span>
            <h2>{mode.title}</h2>
            <p>{mode.copy}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
