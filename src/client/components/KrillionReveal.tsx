import type { ReactNode } from 'react';
import { TIERS, tierForPoints, type TierId } from '../../shared/krillion';
import type { PublicPlayer } from '../../shared/multiplayer';

export const TIER_COLOR: Record<string, string> = {
  mainstream: '#d7e1f2',
  seasonal: '#7deaff',
  veteran: '#ffb35c',
  sakuga: '#ff7bac',
  shrine: '#bfa7ff',
  celestial: '#ffe08a',
  miss: '#3d4f6e',
};

const MISS = '#3d4f6e';

export function KrillMark({ className }: { className?: string }) {
  return (
    <svg className={className} width="22" height="14" viewBox="0 0 11 7" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="currentColor" d="M0 3h1V2h1V1h2v1h1V1h2v1h1v1h1v1H8v1H6v1H4V6H3V5H2V4H1V3H0z" />
    </svg>
  );
}

export function KrillionPersonalReveal({
  tierId,
  tierLabel,
  answer,
  points,
  meters,
  blurb,
  action,
}: {
  tierId: TierId | 'miss' | string;
  tierLabel: string;
  answer: string | null;
  points: number;
  meters: number;
  blurb: string;
  action?: ReactNode;
}) {
  const index = TIERS.findIndex((tier) => tier.id === tierId);
  const color = tierId === 'miss' ? MISS : TIER_COLOR[tierId] || MISS;
  return (
    <div className="kr-reveal kr-reveal-mine" role="status" style={{ ['--kr-tier' as string]: color }} data-testid="krillion-reveal">
      <span className="kr-reveal-art">
        <KrillMark className="kr-icon" />
      </span>
      <p className="kr-reveal-tier">{tierLabel}</p>
      <div className="kr-meter" aria-hidden="true">
        <span>Common</span>
        <span className="kr-meter-pips">
          {TIERS.map((tier, pip) => (
            <span
              key={tier.id}
              className="kr-meter-pip"
              data-lit={pip <= index ? '' : undefined}
              style={{ ['--kr-pip' as string]: TIER_COLOR[tier.id], ['--kr-i' as string]: pip }}
            />
          ))}
        </span>
        <span>Rare</span>
      </div>
      <p className="kr-reveal-answer">{answer ? `“${answer}”` : 'No catch'}</p>
      <p className="kr-reveal-points">
        <b>+{points} PTS</b> · sink {meters}m
      </p>
      <p className="kr-reveal-blurb">{blurb}</p>
      {action && <div className="kr-nextbar">{action}</div>}
    </div>
  );
}

export function KrillionPartyBoard({
  youName,
  youTier,
  youPoints,
  players,
  youId,
  action,
}: {
  youName: string | null;
  youTier: string | null;
  youPoints: number;
  players: PublicPlayer[];
  youId: string;
  action?: ReactNode;
}) {
  const rows = [...players].sort((a, b) => {
    const points = Math.round(b.elevation / 10) - Math.round(a.elevation / 10);
    if (points) return points;
    const aPoints = Math.round(a.elevation / 10);
    if (aPoints > 0 && a.pace != null && b.pace != null && a.pace !== b.pace) return a.pace - b.pace;
    return a.name.localeCompare(b.name);
  });
  const tier = youName && youPoints > 0 ? tierForPoints(youPoints) : null;
  return (
    <div className="kr-board" data-testid="krillion-board">
      <p className="kr-board-head">
        {youName ? (
          <>
            You said <b>{youName}</b> · <span style={{ color: tier ? TIER_COLOR[tier.id] : MISS }}>{youTier}</span> +{youPoints}
          </>
        ) : (
          'No catch this time.'
        )}
      </p>
      <ol className="kr-board-rows">
        {rows.map((player, index) => {
          const points = Math.round(player.elevation / 10);
          const miss = points <= 0 || !player.revealAnswer;
          const rowTier = miss ? null : tierForPoints(points);
          const color = rowTier ? TIER_COLOR[rowTier.id] : MISS;
          return (
            <li
              key={player.id}
              className="kr-board-row"
              data-me={player.id === youId ? '' : undefined}
              data-miss={miss ? '' : undefined}
              style={{ ['--kr-tier' as string]: color }}
            >
              <span className="kr-board-rank">{index + 1}</span>
              <KrillMark className="kr-board-krill" />
              <span className="kr-board-who">{player.name}</span>
              <span className="kr-board-said">{miss ? 'No catch' : player.revealAnswer}</span>
              <span className="kr-board-tier">{rowTier ? rowTier.label : 'No catch'}</span>
              <span className="kr-board-pts">{points > 0 ? `+${points}` : '0'}</span>
            </li>
          );
        })}
      </ol>
      {action && <div className="kr-nextbar">{action}</div>}
    </div>
  );
}

export function KrillionStandings({
  players,
  youId,
  actions,
}: {
  players: PublicPlayer[];
  youId: string;
  actions?: ReactNode;
}) {
  const rows = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return (
    <div className="kr-standings" data-testid="leaderboard">
      <p className="kr-board-head">Standings</p>
      <ol className="kr-stand-list">
        {rows.map((player, index) => {
          const points = Math.round(player.score / 10);
          const tier = points > 0 ? tierForPoints(Math.min(100, points)) : null;
          return (
            <li key={player.id} className="kr-stand" data-me={player.id === youId ? '' : undefined} style={{ ['--kr-tier' as string]: tier ? TIER_COLOR[tier.id] : MISS }}>
              <div className="kr-stand-row" data-podium={index === 0 ? '' : undefined}>
                <span className="kr-stand-rank">{index + 1}</span>
                <span className="kr-stand-face">
                  <KrillMark className="kr-stand-krill" />
                </span>
                <span className="kr-stand-who">
                  <span className="kr-stand-name">
                    <span className="kr-stand-nick">{player.name}</span>
                    {player.id === youId && <span className="kr-stand-you">(you)</span>}
                  </span>
                  <span className="kr-stand-sub" data-tier={tier ? '' : undefined}>
                    {tier ? tier.label : 'No catch'}
                  </span>
                </span>
                <span className="kr-stand-depth">{player.score.toLocaleString()}m</span>
              </div>
            </li>
          );
        })}
      </ol>
      {actions && <div className="kr-nextbar">{actions}</div>}
    </div>
  );
}
