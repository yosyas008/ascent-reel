import { loadStats } from '../stats';

export function StatsPage() {
  const stats = loadStats();
  const rows = [
    ['Animedle daily', stats.anidle],
    ['Anillion daily', stats.krillion],
    ['Classic daily', stats.classic],
  ] as const;
  return (
    <section>
      <p className="kicker">On this browser</p>
      <h1>Streaks and best climbs</h1>
      <p className="lede">Daily results stay in local storage. Nothing is uploaded.</p>
      <div className="stat-grid">
        {rows.map(([label, row]) => (
          <article key={label}>
            <h2>{label}</h2>
            <p>
              <strong>{row.streak}</strong> day streak
            </p>
            <p>
              {row.wins} wins · {row.plays} played
            </p>
            <p>Best score {row.best.toLocaleString()}</p>
            <p>Last win {row.lastWin || '—'}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
