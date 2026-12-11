import { useEffect, useId, useRef, useState } from 'react';
import type { SearchHit } from '../../shared/api';
import { api } from '../api';

export function SearchBox({
  kind,
  placeholder,
  disabled,
  onPick,
}: {
  kind: 'anime' | 'anidle' | 'character';
  placeholder: string;
  disabled?: boolean;
  onPick: (hit: SearchHit) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const token = useRef(0);

  useEffect(() => {
    if (query.trim().length < 1) {
      setHits([]);
      return;
    }
    const current = ++token.current;
    const handle = window.setTimeout(() => {
      api
        .search(query, kind)
        .then((next) => {
          if (current === token.current) {
            setHits(next);
            setCursor(0);
            setOpen(true);
          }
        })
        .catch(() => {
          if (current === token.current) setHits([]);
        });
    }, 90);
    return () => window.clearTimeout(handle);
  }, [query, kind]);

  function choose(hit: SearchHit) {
    setQuery('');
    setHits([]);
    setOpen(false);
    onPick(hit);
  }

  return (
    <div className="search">
      <input
        data-testid="search-input"
        value={query}
        disabled={disabled}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => hits.length && setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setCursor((value) => Math.min(hits.length - 1, value + 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setCursor((value) => Math.max(0, value - 1));
          } else if (event.key === 'Enter' && hits[cursor]) {
            event.preventDefault();
            choose(hits[cursor]);
          } else if (event.key === 'Escape') setOpen(false);
        }}
      />
      {open && hits.length > 0 && (
        <ul id={listId} role="listbox" className="search-list">
          {hits.map((hit, index) => (
            <li key={hit.id}>
              <button
                type="button"
                role="option"
                data-testid="search-option"
                aria-selected={index === cursor}
                className={index === cursor ? 'active' : ''}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(hit)}
              >
                {hit.image && <img src={hit.image} alt="" />}
                <span>
                  <strong>{hit.title}</strong>
                  <small>{hit.subtitle}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
