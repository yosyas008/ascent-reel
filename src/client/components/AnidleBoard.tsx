import type { ReactNode } from 'react';
import type { AnidleRow, KnownFacets, Ranges, Season } from '../../shared/types';
import { formatSpan, seasonLabel } from '../../shared/anidle';

const HEADS = ['Cover', 'Year', 'Season', 'Episodes', 'Score', 'Studios', 'Genres', 'Tags'];

function pills(column: AnidleRow['genres']) {
  const items = [...column.matched.map((name) => ({ name, hit: true })), ...column.missed.map((name) => ({ name, hit: false }))];
  if (!items.length) return <em>—</em>;
  return items.map((item) => (
    <i key={item.name} className={item.hit ? 'hit' : ''}>
      {item.name}
    </i>
  ));
}

function Tile({ status, children }: { status: string; children: ReactNode }) {
  return <div className={`tile ${status}`}>{children}</div>;
}

export function AnidleBoard({
  ranges,
  seasons,
  known,
  rows,
  coverUrl,
}: {
  ranges: Ranges | null;
  seasons: Season[];
  known: KnownFacets;
  rows: AnidleRow[];
  coverUrl?: string | null;
}) {
  return (
    <div className="board-scroll">
      <div className="board" data-testid="anidle-board">
        <div className="board-row head">
          {HEADS.map((head) => (
            <span key={head}>{head}</span>
          ))}
        </div>
        <div className="board-row mystery">
          <div className="tile mystery cover">
            {coverUrl ? <img src={coverUrl} alt="Blurred mystery cover" /> : <span>?</span>}
          </div>
          <div className="tile mystery" data-testid="mystery-year">
            {ranges ? formatSpan(ranges.year) : '—'}
          </div>
          <div className="tile mystery">{seasons.length === 1 ? seasonLabel(seasons[0]) : seasons.map(seasonLabel).join(' · ') || '?'}</div>
          <div className="tile mystery">{ranges ? formatSpan(ranges.episodes) : '—'}</div>
          <div className="tile mystery" data-testid="mystery-score">
            {ranges ? `Score ${formatSpan(ranges.score)}` : '—'}
          </div>
          <div className="tile mystery">{known.studios.join(' · ') || '?'}</div>
          <div className="tile mystery">{known.genres.join(' · ') || '?'}</div>
          <div className="tile mystery">{known.tags.join(' · ') || '?'}</div>
        </div>
        {rows.map((row) => (
          <div className="board-row" data-testid="guess-row" key={`${row.id}-${row.title}`}>
            <div className="tile cover">
              {row.cover ? <img src={row.cover} alt="" /> : <span>{row.title.slice(0, 1)}</span>}
            </div>
            <Tile status={row.year.status}>
              {row.year.value}
              {row.year.status === 'higher' && <b>▲</b>}
              {row.year.status === 'lower' && <b>▼</b>}
            </Tile>
            <Tile status={row.season.status}>{seasonLabel(row.season.value)}</Tile>
            <Tile status={row.episodes.status}>
              {row.episodes.value}
              {row.episodes.status === 'higher' && <b>▲</b>}
              {row.episodes.status === 'lower' && <b>▼</b>}
            </Tile>
            <Tile status={row.score.status}>
              {row.score.value}
              {row.score.status === 'higher' && <b>▲</b>}
              {row.score.status === 'lower' && <b>▼</b>}
            </Tile>
            <Tile status={row.studios.status}>{pills(row.studios)}</Tile>
            <Tile status={row.genres.status}>{pills(row.genres)}</Tile>
            <Tile status={row.tags.status}>{pills(row.tags)}</Tile>
          </div>
        ))}
      </div>
    </div>
  );
}
