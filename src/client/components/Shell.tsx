import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { utcDate } from '../../shared/text';
import { DiveMenu } from './DiveMenu';
import { loadStats } from '../stats';

const LINKS = [
  { to: '/classic/screenshot', label: 'Guess The Anime', icon: 'frame', match: '/classic/screenshot' },
  { to: '/classic/character', label: 'Guess The Characters', icon: 'face', match: '/classic/character' },
  { to: '/classic/opening', label: 'Guess The Opening', icon: 'note', match: '/classic/opening' },
  { to: '/classic/ending', label: 'Guess The Ending', icon: 'end', match: '/classic/ending' },
  { to: '/anidle/daily', label: 'Animedle', icon: 'grid', match: '/anidle' },
  { to: '/krillion', label: 'Anillion', icon: 'dive', match: '/krillion' },
  { to: '/play', label: 'Multiplayer', icon: 'people', match: '/play' },
] as const;

function Icon({ name }: { name: string }) {
  if (name === 'frame') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M7 15l3-4 2 3 2-2 3 3" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (name === 'face') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M5 19c1.5-3 3.8-4.5 7-4.5S17.5 16 19 19" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (name === 'note') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 17V6l10-2v11" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="7" cy="17" r="2.5" fill="currentColor" />
        <circle cx="17" cy="15" r="2.5" fill="currentColor" />
      </svg>
    );
  }
  if (name === 'end') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="6" width="14" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M17 10l4-2v8l-4-2z" fill="currentColor" />
      </svg>
    );
  }
  if (name === 'grid') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="4" width="6" height="6" fill="currentColor" />
        <rect x="14" y="4" width="6" height="6" fill="currentColor" />
        <rect x="4" y="14" width="6" height="6" fill="currentColor" />
        <rect x="14" y="14" width="6" height="6" fill="currentColor" />
      </svg>
    );
  }
  if (name === 'dive') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 15c2-4 4-4 6 0s4 4 6 0 4-4 4 0" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 4v7" stroke="currentColor" strokeWidth="2" />
        <path d="M9 8l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="8" cy="9" r="2.5" fill="currentColor" />
      <circle cx="16" cy="9" r="2.5" fill="currentColor" />
      <path d="M3 18c1-3 2.8-4 5-4s4 1 5 4M11 18c1-3 2.8-4 5-4s4 1 5 4" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function Shell() {
  const location = useLocation();
  const stats = loadStats();
  const [open, setOpen] = useState(false);
  const krillion = location.pathname.startsWith('/krillion');
  const play = location.pathname.startsWith('/play');
  const score = stats.anidle.best + stats.classic.best;
  const playedToday = stats.anidle.lastPlay === utcDate();

  if (krillion) {
    return (
      <div className="shell shell-krillion">
        <Outlet />
      </div>
    );
  }

  return (
    <div className={`shell ${open ? 'nav-open' : ''}`}>
      <aside className="drawer">
        <div className="drawer-top">
          <NavLink to="/" className="brand-word" onClick={() => setOpen(false)}>
            Ascent Reel
          </NavLink>
          <button type="button" className="menu-button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
        <nav className="nav-list">
          {LINKS.map((link) => {
            const active = location.pathname.startsWith(link.match);
            return (
              <NavLink key={link.to} to={link.to} className={active ? 'nav-link active' : 'nav-link'} onClick={() => setOpen(false)}>
                <Icon name={link.icon} />
                <span>{link.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="nav-foot">
          <NavLink to="/stats" className={location.pathname.startsWith('/stats') ? 'nav-link active' : 'nav-link'} onClick={() => setOpen(false)}>
            Stats
          </NavLink>
          <p className="today-score">
            Daily Animedle
            <strong>{playedToday ? 'Played today' : 'Not played today'}</strong>
          </p>
          <p className="streak-note">
            {stats.anidle.streak} day streak · best {score.toLocaleString()}
          </p>
        </div>
      </aside>
      <div className={play ? 'stage-col stage-fill' : 'stage-col'}>
        <main className={play ? 'game-column game-fill' : 'game-column'}>
          <Outlet />
        </main>
        <DiveMenu open={open} onClose={() => setOpen(false)} />
        {!play && <footer className="footer-note">
          © {new Date().getFullYear()} Ascent Reel · Unofficial fan arcade. Catalog from AniList. Theme audio from the AnimeThemes CDN when a track is published there.
        </footer>}
      </div>
    </div>
  );
}
