/**
 * Seed a compact Krillion catalog from AniList (no key).
 * Writes data/krillion-index.json.gz. Anidle and Classic keep data/anime.json.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data/krillion-index.json.gz');
const PAGES = 70;
const PER_PAGE = 50;

const QUERY = `query ($page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage }
    media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
      id
      title { romaji english native }
      synonyms
      format
      season
      seasonYear
      episodes
      averageScore
      popularity
      favourites
      startDate { year month }
      studios(isMain: true) { nodes { name } }
      genres
      tags { name rank isMediaSpoiler }
      characters(perPage: 4, sort: [ROLE, FAVOURITES_DESC]) {
        edges { role node { id name { full native alternative } } }
      }
    }
  }
}`;

const BORING = new Set([
  'Male Protagonist',
  'Female Protagonist',
  'Primarily Teen Cast',
  'Primarily Adult Cast',
  'Primarily Male Cast',
  'Primarily Female Cast',
  'Primarily Child Cast',
  'Ensemble Cast',
  'Heterosexual',
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function anilist(page) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { page, perPage: PER_PAGE } }),
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 429) {
      await sleep(1200 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors).slice(0, 240));
    return json.data.Page;
  }
  throw new Error('AniList rate limit');
}

function seasonFrom(media) {
  if (media.season) return media.season;
  const month = media.startDate?.month;
  if (!month) return null;
  if (month <= 3) return 'WINTER';
  if (month <= 6) return 'SPRING';
  if (month <= 9) return 'SUMMER';
  return 'FALL';
}

function mapMedia(media) {
  const genres = media.genres || [];
  if (genres.includes('Hentai')) return null;
  if (!['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'].includes(media.format)) return null;
  const romaji = media.title?.romaji || media.title?.english || '';
  if (!romaji) return null;
  const tags = (media.tags || [])
    .filter((tag) => !tag.isMediaSpoiler && tag.rank >= 45 && !BORING.has(tag.name))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 8)
    .map((tag) => tag.name);
  const aliases = (media.synonyms || []).filter((syn) => /[A-Za-z0-9]/.test(syn) && syn.length <= 48).slice(0, 8);
  const characters = (media.characters?.edges || [])
    .filter((edge) => edge?.node?.name?.full && (edge.role === 'MAIN' || edge.role === 'SUPPORTING'))
    .slice(0, 4)
    .map((edge) => ({
      id: edge.node.id,
      name: edge.node.name.full,
      native: edge.node.name.native || '',
      aliases: (edge.node.name.alternative || []).filter((name) => name && name.length <= 40).slice(0, 3),
      role: edge.role,
      image: null,
    }));
  const year = media.seasonYear || media.startDate?.year || null;
  const episodes = media.format === 'MOVIE' ? media.episodes || 1 : media.episodes ?? null;
  return {
    id: media.id,
    titles: { romaji, english: media.title?.english || null, native: media.title?.native || null },
    aliases,
    format: media.format,
    season: seasonFrom(media),
    year,
    episodes,
    score: media.averageScore ?? null,
    popularity: media.popularity || 0,
    favourites: media.favourites || 0,
    studios: (media.studios?.nodes || []).map((node) => node.name).filter(Boolean).slice(0, 3),
    genres,
    tags,
    cover: null,
    banner: null,
    color: null,
    synopsis: '',
    characters,
    anidle: false,
  };
}

const byId = new Map();
for (let page = 1; page <= PAGES; page += 1) {
  const result = await anilist(page);
  for (const media of result.media) {
    const anime = mapMedia(media);
    if (anime) byId.set(anime.id, anime);
  }
  console.log(`page ${page}: ${byId.size}`);
  if (!result.pageInfo.hasNextPage) break;
  await sleep(700);
}

const anime = [...byId.values()].sort((a, b) => b.favourites - a.favourites);
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, gzipSync(Buffer.from(JSON.stringify(anime))));
const check = JSON.parse(gunzipSync(await readFile(OUT)).toString());
console.log(`wrote ${check.length} anime`);
