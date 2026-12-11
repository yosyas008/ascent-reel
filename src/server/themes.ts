import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { Anime } from '../shared/types';
import { projectRoot } from './dataset';

export interface ThemeTrack {
  url: string;
  kind: 'audio' | 'video';
}

interface ThemePack {
  openings: ThemeTrack[];
  endings: ThemeTrack[];
}

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const memory = new Map<number, ThemePack>();
const misses = new Set<string>();

export function loadThemes(root = projectRoot()): void {
  const file = path.join(root, 'data/themes.json');
  if (!existsSync(file)) return;
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as Record<string, ThemePack>;
  for (const [id, pack] of Object.entries(parsed)) memory.set(Number(id), pack);
}

export function themeUrl(animeId: number, kind: 'opening' | 'ending'): string | null {
  const pack = memory.get(animeId);
  const list = kind === 'opening' ? pack?.openings : pack?.endings;
  return list?.[0]?.url ?? null;
}

function pascal(input: string): string {
  const words = input
    .replace(/×/g, ' x ')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words
    .map((word) => (/^\d+$/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join('');
}

function candidates(anime: Anime): string[] {
  const titles = [anime.titles.romaji, anime.titles.english].filter((title): title is string => Boolean(title));
  const slugs: string[] = [];
  for (const title of titles) {
    slugs.push(pascal(title));
    slugs.push(pascal(title.split(/\s+[-–—]\s+|[:~]/)[0] ?? title));
    slugs.push(pascal(title.replace(/\(.*?\)/g, '')));
  }
  return [...new Set(slugs.filter((slug) => slug.length >= 3))].slice(0, 4);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probe(slug: string, suffix: 'OP1' | 'ED1'): Promise<ThemeTrack | null> {
  const targets: [string, ThemeTrack['kind']][] = [
    [`https://a.animethemes.moe/${slug}-${suffix}.ogg`, 'audio'],
    [`https://v.animethemes.moe/${slug}-${suffix}.webm`, 'video'],
  ];
  for (const [url, kind] of targets) {
    if (misses.has(url)) continue;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { 'user-agent': UA, range: 'bytes=0-16' },
          signal: AbortSignal.timeout(5000),
        });
        const type = res.headers.get('content-type') || '';
        if ((res.status === 200 || res.status === 206) && (type.includes('audio') || type.includes('video') || type.includes('ogg'))) {
          return { url, kind };
        }
        if ((res.status === 503 || res.status === 429) && attempt < 2) {
          await res.body?.cancel().catch(() => undefined);
          await wait(250 * (attempt + 1));
          continue;
        }
        await res.body?.cancel().catch(() => undefined);
        if (res.status !== 503 && res.status !== 429) misses.add(url);
        break;
      } catch {
        if (attempt < 2) {
          await wait(250 * (attempt + 1));
          continue;
        }
        misses.add(url);
      }
    }
  }
  return null;
}

export async function resolveTheme(anime: Anime, kind: 'opening' | 'ending'): Promise<string | null> {
  const seeded = themeUrl(anime.id, kind);
  if (seeded) return seeded;
  const suffix = kind === 'opening' ? 'OP1' : 'ED1';
  for (const slug of candidates(anime)) {
    const hit = await probe(slug, suffix);
    if (!hit) continue;
    const pack = memory.get(anime.id) ?? { openings: [], endings: [] };
    const list = kind === 'opening' ? pack.openings : pack.endings;
    if (!list.some((track) => track.url === hit.url)) list.push(hit);
    memory.set(anime.id, pack);
    persist();
    return hit.url;
  }
  return null;
}

let persistTimer: NodeJS.Timeout | null = null;

function persist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const root = projectRoot();
    const dir = path.join(root, 'data/cache');
    mkdirSync(dir, { recursive: true });
    const payload: Record<string, ThemePack> = {};
    for (const [id, pack] of memory) payload[String(id)] = pack;
    writeFileSync(path.join(dir, 'themes-runtime.json'), JSON.stringify(payload));
  }, 1500);
}
