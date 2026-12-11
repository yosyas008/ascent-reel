import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { isAnidleAnime } from '../shared/anidle';
import { CATEGORIES } from '../shared/krillion';
import { buildCatalogPrompts } from '../shared/promptCatalog';
import type { SearchField } from '../shared/search';
import { displayTitle } from '../shared/text';
import type { Anime, AnidleAnime, Character, KrillionPrompt } from '../shared/types';

export interface CharacterRef {
  character: Character;
  anime: Anime;
}

export interface Dataset {
  anime: Anime[];
  byId: Map<number, Anime>;
  easy: AnidleAnime[];
  daily: AnidleAnime[];
  hard: AnidleAnime[];
  screens: Anime[];
  characters: CharacterRef[];
  prompts: KrillionPrompt[];
  krillion: Anime[];
  categories: { id: string; label: string }[];
}

export function projectRoot(): string {
  return path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
}

export async function loadDataset(root = projectRoot()): Promise<Dataset> {
  const anime = JSON.parse(readFileSync(path.join(root, 'data/anime.json'), 'utf8')) as Anime[];
  const indexPath = path.join(root, 'data/krillion-index.json.gz');
  const krillion = existsSync(indexPath)
    ? (JSON.parse(gunzipSync(readFileSync(indexPath)).toString()) as Anime[])
    : anime;
  const bank = { prompts: buildCatalogPrompts(anime) };
  const byId = new Map(anime.map((item) => [item.id, item]));
  const eligible = anime.filter(isAnidleAnime).sort((a, b) => b.favourites - a.favourites);
  const easy = eligible.slice(0, 100);
  const hard = eligible.length > 140 ? eligible.slice(100) : eligible.slice(Math.min(40, eligible.length - 1));
  const characters: CharacterRef[] = [];
  for (const show of anime) {
    for (const character of show.characters) {
      if (character.image) characters.push({ character, anime: show });
    }
  }
  characters.sort((a, b) => b.anime.favourites - a.anime.favourites);
  return {
    anime,
    byId,
    easy,
    daily: eligible.slice(0, Math.min(160, eligible.length)),
    hard: hard.length ? hard : eligible,
    screens: [...anime].filter((item) => item.cover || item.banner).sort((a, b) => b.favourites - a.favourites),
    characters,
    prompts: bank.prompts,
    krillion,
    categories: CATEGORIES.map((category) => ({ id: category.id, label: category.label })),
  };
}

export function animeFields(anime: Anime): SearchField[] {
  const fields: SearchField[] = [];
  if (anime.titles.english) fields.push({ text: anime.titles.english, weight: 1 });
  fields.push({ text: anime.titles.romaji, weight: 0.98 });
  if (anime.titles.native) fields.push({ text: anime.titles.native, weight: 0.9 });
  for (const alias of anime.aliases) fields.push({ text: alias, weight: alias.length <= 5 ? 1.12 : 1.02 });
  return fields;
}

export function characterFields(ref: CharacterRef): SearchField[] {
  return [
    { text: ref.character.name, weight: 1 },
    { text: ref.character.native, weight: 0.9 },
    ...ref.character.aliases.map((alias) => ({ text: alias, weight: 1.04 })),
    { text: displayTitle(ref.anime.titles), weight: 0.55 },
  ];
}
