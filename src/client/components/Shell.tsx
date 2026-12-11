import { NavLink, Outlet } from 'react-router-dom';
import { loadStats } from '../stats';

export function Shell() {
  const stats = loadStats();
  return (
    <div className="app">
      <header className="nav">
        <NavLink to="/" className="brand">
          <span className="mark" aria-hidden="true" />
          <span>
            Ascent Reel
            <small>Guess. Deduce. Climb.</small>
          </span>
        </NavLink>
        <nav>
          <NavLink to="/anidle/daily">Anidle</NavLink>
          <NavLink to="/classic/screenshot">Frames</NavLink>
          <NavLink to="/krillion">Krillion</NavLink>
          <NavLink to="/play">Multiplayer</NavLink>
          <NavLink to="/stats">Stats</NavLink>
        </nav>
        <div className="streak" title="Daily Anidle streak">
          <span>{stats.anidle.streak}</span>
          day streak
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer>
        Unofficial fan arcade. Catalog from AniList. Theme audio from the AnimeThemes CDN when a track is published there.
        Not affiliated with AniGuessr or Anime Krillion.
      </footer>
    </div>
  );
}
