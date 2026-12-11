import type { AnidleRow, KnownFacets, Ranges, Season, SetColumn } from '../../shared/types';
import { formatSpan, seasonLabel } from '../../shared/anidle';
import { RemoteImage } from './RemoteImage';

const HEADS = ['Title', 'Year', 'Season', 'Episodes', 'Score', 'Studios', 'Genres', 'Tags'];

function toneOf(status: string): string {
  if (status === 'exact') return 'exact';
  if (status === 'partial' || status === 'higher' || status === 'lower') return status;
  return 'miss';
}

function Stack({ column }: { column: SetColumn }) {
  const items = [...column.matched.map((name) => ({ name, hit: true })), ...column.missed.map((name) => ({ name, hit: false }))];
  if (!items.length) return <span className="miss">—</span>;
  return (
    <span className={`stack ${toneOf(column.status)}`}>
      {items.map((item) => (
        <span key={item.name} className={item.hit ? 'hit' : 'miss'}>
          {item.name}
        </span>
      ))}
    </span>
  );
}

function Direction({ dir }: { dir: 'up' | 'down' }) {
  return (
    <svg className="arrow" viewBox="0 0 24 24" aria-hidden="true">
      <path d={dir === 'up' ? 'M4 16l8-10 8 10z' : 'M4 8l8 10 8-10z'} fill="currentColor" />
    </svg>
  );
}

function Num({
  status,
  value,
  testId,
}: {
  status?: string;
  value: string | number;
  testId?: string;
}) {
  const dir = status === 'higher' ? 'up' : status === 'lower' ? 'down' : null;
  return (
    <td className={`num ${status ? toneOf(status) : ''}`} data-testid={testId}>
      {dir ? <Direction dir={dir} /> : null}
      <span className="num-value">{value}</span>
    </td>
  );
}

function rowSolved(row: AnidleRow): boolean {
  return [row.year, row.season, row.episodes, row.score, row.studios, row.genres, row.tags].every((cell) => cell.status === 'exact');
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
      <table className="anidle-table" data-testid="anidle-board">
        <thead>
          <tr>
            {HEADS.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="summary">
            <td className="title">
              <span className="thumb mystery">
                {coverUrl ? <RemoteImage src={coverUrl} alt="Blurred mystery cover" /> : <span>?</span>}
              </span>
              <span>Summary</span>
            </td>
            <Num testId="mystery-year" value={ranges ? formatSpan(ranges.year) : '—'} />
            <td>{seasons.length === 1 ? seasonLabel(seasons[0]) : seasons.map(seasonLabel).join(' · ') || '?'}</td>
            <Num value={ranges ? formatSpan(ranges.episodes) : '—'} />
            <Num testId="mystery-score" value={ranges ? formatSpan(ranges.score) : '—'} />
            <td className={known.studios.length ? 'known-exact' : ''}>{known.studios.join(' · ') || '?'}</td>
            <td className={known.genres.length ? 'known-exact' : ''}>{known.genres.join(' · ') || '?'}</td>
            <td className={known.tags.length ? 'known-partial' : ''}>{known.tags.join(' · ') || '?'}</td>
          </tr>
          {rows.map((row) => (
            <tr data-testid="guess-row" key={`${row.id}-${row.title}`}>
              <td className={`title ${rowSolved(row) ? 'exact' : 'miss'}`}>
                <span className="thumb">
                  <RemoteImage src={row.cover} alt="" compact />
                </span>
                <span>{row.title}</span>
              </td>
              <Num status={row.year.status} value={row.year.value} />
              <td className={toneOf(row.season.status)}>{seasonLabel(row.season.value)}</td>
              <Num status={row.episodes.status} value={row.episodes.value} />
              <Num status={row.score.status} value={row.score.value} />
              <td>
                <Stack column={row.studios} />
              </td>
              <td>
                <Stack column={row.genres} />
              </td>
              <td>
                <Stack column={row.tags} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
