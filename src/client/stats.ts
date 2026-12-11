import { shiftDate, utcDate } from '../shared/text';

export interface DailyStat {
  lastPlay: string;
  lastWin: string;
  streak: number;
  best: number;
  wins: number;
  plays: number;
}

export interface StatsFile {
  anidle: DailyStat;
  krillion: DailyStat;
  classic: DailyStat;
}

const KEY = 'ascent-reel-stats-v1';

function blank(): DailyStat {
  return { lastPlay: '', lastWin: '', streak: 0, best: 0, wins: 0, plays: 0 };
}

export function loadStats(): StatsFile {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '') as StatsFile;
    return {
      anidle: { ...blank(), ...parsed.anidle },
      krillion: { ...blank(), ...parsed.krillion },
      classic: { ...blank(), ...parsed.classic },
    };
  } catch {
    return { anidle: blank(), krillion: blank(), classic: blank() };
  }
}

export function recordDaily(game: keyof StatsFile, won: boolean, score = 0, date = utcDate()): DailyStat {
  const stats = loadStats();
  const row = stats[game];
  if (row.lastPlay === date) return row;
  row.plays += 1;
  row.lastPlay = date;
  if (won) {
    row.wins += 1;
    row.streak = row.lastWin === shiftDate(date, -1) ? row.streak + 1 : 1;
    row.lastWin = date;
    row.best = Math.max(row.best, score || row.streak);
  } else {
    row.streak = 0;
  }
  localStorage.setItem(KEY, JSON.stringify(stats));
  return row;
}
