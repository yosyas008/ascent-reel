import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';

const LINKS = [
  { to: '/classic/screenshot', label: 'Guess The Anime' },
  { to: '/classic/character', label: 'Guess The Characters' },
  { to: '/classic/opening', label: 'Guess The Opening' },
  { to: '/classic/ending', label: 'Guess The Ending' },
  { to: '/anidle/daily', label: 'Animedle' },
  { to: '/krillion', label: 'Anillion' },
  { to: '/play', label: 'Multiplayer' },
  { to: '/', label: 'Home' },
];

export function DiveMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div className={`dive-menu ${open ? 'on' : ''}`}>
      <button type="button" className="dive-menu-backdrop" aria-label="Close menu" onClick={onClose} />
      <aside className="dive-menu-panel" aria-hidden={!open}>
        <p className="brand-word">Ascent Reel</p>
        <nav>
          {LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} className="nav-link" onClick={onClose}>
              {link.label}
            </NavLink>
          ))}
        </nav>
      </aside>
    </div>
  );
}
