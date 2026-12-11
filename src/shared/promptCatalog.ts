import type { CategoryId } from './krillion';
import { displayTitle, normalize } from './text';
import type { Anime, Character, KrillionAnswer, KrillionPrompt } from './types';

function rarity(index: number, total: number): number {
  if (total <= 1) return 28;
  const t = index / (total - 1);
  return Math.max(6, Math.min(96, Math.round(6 + Math.pow(t, 0.85) * 88)));
}

function spread<T>(items: T[], limit = 14): T[] {
  if (items.length <= limit) return items;
  const picked: T[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < limit; i += 1) {
    const index = Math.round((i * (items.length - 1)) / (limit - 1));
    if (seen.has(index)) continue;
    seen.add(index);
    picked.push(items[index]);
  }
  return picked;
}

function addAlias(aliases: string[], used: Set<string>, nameKey: string, value: string | null | undefined): void {
  if (!value) return;
  const cleaned = value.replace(/\(.*?\)/g, '').trim();
  const key = normalize(cleaned);
  if (!key || key === nameKey || used.has(key) || cleaned.length > 48 || aliases.length >= 6) return;
  used.add(key);
  aliases.push(cleaned);
}

function cleanLabel(value: string): string {
  return value.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
}

function showAnswer(anime: Anime, points: number, used: Set<string>): KrillionAnswer | null {
  const name = cleanLabel(displayTitle(anime.titles));
  const key = normalize(name);
  if (!key || used.has(key)) return null;
  used.add(key);
  const aliases: string[] = [];
  addAlias(aliases, used, key, anime.titles.romaji);
  addAlias(aliases, used, key, anime.titles.english);
  addAlias(aliases, used, key, anime.titles.native);
  for (const alias of anime.aliases) {
    if (/[A-Za-z0-9]/.test(alias)) addAlias(aliases, used, key, alias);
  }
  return { name, aliases, points };
}

function charAnswer(character: Character, points: number, used: Set<string>): KrillionAnswer | null {
  const name = cleanLabel(character.name);
  const key = normalize(name);
  if (!key || used.has(key)) return null;
  used.add(key);
  const aliases: string[] = [];
  const parts = name.split(/\s+/);
  if (parts.length === 2) addAlias(aliases, used, key, `${parts[1]} ${parts[0]}`);
  addAlias(aliases, used, key, character.native);
  for (const alias of character.aliases) addAlias(aliases, used, key, alias);
  return { name, aliases, points };
}

function fromShows(id: string, category: CategoryId, prompt: string, hint: string, pool: Anime[], pred?: (anime: Anime) => boolean): KrillionPrompt | null {
  const unique = new Map<number, Anime>();
  for (const anime of [...pool].sort((a, b) => b.favourites - a.favourites)) unique.set(anime.id, anime);
  const list = spread([...unique.values()]);
  if (list.length < 6) return null;
  const used = new Set<string>();
  const answers = list
    .map((anime, index) => showAnswer(anime, rarity(index, list.length), used))
    .filter((answer): answer is KrillionAnswer => Boolean(answer));
  if (answers.length < 6) return null;
  const points = answers.map((answer) => answer.points);
  if (Math.max(...points) - Math.min(...points) < 18) return null;
  return { id, category, prompt, hint, answers, accept: pred };
}

function fromChars(
  id: string,
  category: CategoryId,
  prompt: string,
  hint: string,
  pool: { anime: Anime; character: Character }[],
): KrillionPrompt | null {
  const sorted = [...pool].sort((a, b) => {
    const aw = a.anime.favourites * (a.character.role === 'MAIN' ? 1 : 0.55);
    const bw = b.anime.favourites * (b.character.role === 'MAIN' ? 1 : 0.55);
    return bw - aw;
  });
  const list = spread(sorted);
  if (list.length < 6) return null;
  const used = new Set<string>();
  const answers = list
    .map((item, index) => charAnswer(item.character, rarity(index, list.length), used))
    .filter((answer): answer is KrillionAnswer => Boolean(answer));
  if (answers.length < 6) return null;
  const points = answers.map((answer) => answer.points);
  if (Math.max(...points) - Math.min(...points) < 18) return null;
  return { id, category, prompt, hint, answers };
}

function textOf(anime: Anime): string {
  return [anime.titles.english, anime.titles.romaji, anime.titles.native, ...anime.aliases].filter(Boolean).join(' ');
}

function hasTag(anime: Anime, tag: string): boolean {
  return anime.tags.includes(tag);
}

function hasGenre(anime: Anime, genre: string): boolean {
  return anime.genres.includes(genre);
}

function studio(anime: Anime, pattern: RegExp): boolean {
  return anime.studios.some((name) => pattern.test(name));
}

function leads(anime: Anime[], pred: (anime: Anime) => boolean): { anime: Anime; character: Character }[] {
  const rows: { anime: Anime; character: Character }[] = [];
  for (const show of anime.filter(pred)) {
    for (const character of show.characters) rows.push({ anime: show, character });
  }
  return rows;
}

export function buildCatalogPrompts(anime: Anime[]): KrillionPrompt[] {
  const prompts: KrillionPrompt[] = [];
  const push = (prompt: KrillionPrompt | null) => {
    if (prompt) prompts.push(prompt);
  };
  const shows = (id: string, category: CategoryId, prompt: string, hint: string, pred: (anime: Anime) => boolean) =>
    push(fromShows(id, category, prompt, hint, anime.filter(pred), pred));
  const cast = (id: string, category: CategoryId, prompt: string, hint: string, pred: (anime: Anime) => boolean) =>
    push(fromChars(id, category, prompt, hint, leads(anime, pred)));

  const shounen = (item: Anime) => hasTag(item, 'Shounen');
  shows('shonen-all', 'shonen', 'Name a shounen anime.', 'Battle series aimed at a teen audience. The obvious hits score the least.', shounen);
  shows('shonen-90s', 'shonen', 'Name a 90s anime classic.', 'A shounen that premiered before 2000.', (item) => shounen(item) && (item.year ?? 9999) >= 1990 && (item.year ?? 9999) < 2000);
  shows('shonen-modern', 'shonen', 'Name a shounen anime from 2015 or later.', 'Newer cour, still a shounen fight or adventure.', (item) => shounen(item) && (item.year ?? 0) >= 2015);
  shows('shonen-school', 'shonen', 'Name a shounen anime set at a school.', 'The classroom, academy, or campus is part of the show.', (item) => shounen(item) && hasTag(item, 'School'));
  shows('shonen-sword', 'shonen', 'Name a shounen anime built around swordplay.', 'Blades, not just fists.', (item) => shounen(item) && hasTag(item, 'Swordplay'));
  cast('shonen-leads', 'shonen', 'Name the lead of a shounen anime.', 'A main character from a shounen series in this catalog.', shounen);
  shows('shonen-studios', 'shonen', 'Name a shounen series from Pierrot, Bones, or MAPPA.', 'Those three studios only.', (item) => shounen(item) && studio(item, /pierrot|bones|mappa/i));

  shows('newgen-2020', 'newgen', 'Name an anime that premiered in the 2020s.', 'First season in 2020 or later.', (item) => (item.year ?? 0) >= 2020);
  shows('newgen-action', 'newgen', 'Name an action anime from 2018 or later.', 'Fights, and a recent premiere.', (item) => hasGenre(item, 'Action') && (item.year ?? 0) >= 2018);
  shows('newgen-romance', 'newgen', 'Name a romance anime from 2016 or later.', 'The relationship is the genre, and the show is recent.', (item) => hasGenre(item, 'Romance') && (item.year ?? 0) >= 2016);
  shows('newgen-isekai', 'newgen', 'Name an isekai that premiered in 2016 or later.', 'Another world, modern wave.', (item) => hasTag(item, 'Isekai') && (item.year ?? 0) >= 2016);
  shows('newgen-mappa', 'newgen', 'Name a MAPPA anime.', 'Anything in the catalog from MAPPA.', (item) => studio(item, /mappa/i));
  cast('newgen-leads', 'newgen', 'Name the lead of a series that started in 2020 or later.', 'Main cast from a 2020s premiere.', (item) => (item.year ?? 0) >= 2020);
  shows('newgen-houses', 'newgen', 'Name a CloverWorks, WIT, or ufotable series from 2016 on.', 'One of those three studios, recent enough.', (item) => (item.year ?? 0) >= 2016 && studio(item, /cloverworks|wit studio|ufotable/i));

  shows('op-adventure', 'onepiece', 'Name a shounen adventure anime.', 'A journey, a crew, or a map. One Piece belongs here, and so do the others.', (item) => hasGenre(item, 'Adventure') && shounen(item));
  shows('op-crew', 'onepiece', 'Name an anime about a found family on the move.', 'Travel or found family. The crew matters more than the tournament.', (item) => hasTag(item, 'Travel') || hasTag(item, 'Found Family'));
  shows('op-classic', 'onepiece', 'Name an adventure anime that premiered before 2012.', 'Older journeys, including the long-runners.', (item) => hasGenre(item, 'Adventure') && (item.year ?? 9999) < 2012);
  cast('op-leads', 'onepiece', 'Name the lead of a shounen adventure.', 'The person the journey follows.', (item) => hasGenre(item, 'Adventure') && shounen(item));
  shows('op-comedy', 'onepiece', 'Name an adventure anime that is also a comedy.', 'The trip is funny on purpose.', (item) => hasGenre(item, 'Adventure') && hasGenre(item, 'Comedy'));
  shows('op-toei', 'onepiece', 'Name a Toei or Pierrot adventure anime.', 'Those studios, adventure genre.', (item) => hasGenre(item, 'Adventure') && studio(item, /toei|pierrot/i));

  cast('naruto-cast', 'naruto', 'Name a character from Naruto or Boruto.', 'Anyone in those series in this catalog, lead or supporting.', (item) => /naruto|boruto/i.test(textOf(item)));
  shows('naruto-pierrot', 'naruto', 'Name a Studio Pierrot shounen.', 'Pierrot’s battle catalog, Naruto included.', (item) => shounen(item) && studio(item, /pierrot/i));
  shows('naruto-power', 'naruto', 'Name a shounen anime with a super-power system.', 'Energy, jutsu-like powers, or a marked ability.', (item) => shounen(item) && hasTag(item, 'Super Power'));
  shows('naruto-era', 'naruto', 'Name a shounen anime that premiered between 2002 and 2014.', 'The long Naruto-era window.', (item) => shounen(item) && (item.year ?? 0) >= 2002 && (item.year ?? 9999) <= 2014);
  cast('naruto-leads', 'naruto', 'Name the lead of a super-power shounen.', 'Main character, power-system show.', (item) => shounen(item) && hasTag(item, 'Super Power'));
  shows('naruto-shows', 'naruto', 'Name a Naruto or Boruto series or film in this catalog.', 'Only titles that are actually Naruto.', (item) => /naruto|boruto/i.test(textOf(item)));

  const legend = (item: Anime) => /dragon ball|bleach|hunter x hunter/i.test(textOf(item));
  shows('legends-shows', 'legends', 'Name a Dragon Ball, Bleach, or Hunter x Hunter title.', 'Series and films from those three only.', legend);
  cast('legends-cast', 'legends', 'Name a character from Dragon Ball, Bleach, or Hunter x Hunter.', 'Anyone those shows contribute to the catalog.', legend);
  shows('legends-classic', 'legends', 'Name a battle anime that premiered before 2010.', 'Action or adventure, old enough to be a classic.', (item) => (hasGenre(item, 'Action') || hasGenre(item, 'Adventure')) && (item.year ?? 9999) < 2010);
  shows('legends-madhouse', 'legends', 'Name a MADHOUSE action anime.', 'MADHOUSE, and it has to be action.', (item) => hasGenre(item, 'Action') && studio(item, /madhouse/i));
  shows('legends-power', 'legends', 'Name a super-power anime from before 2012.', 'The ability is the premise, and the show is not new.', (item) => hasTag(item, 'Super Power') && (item.year ?? 9999) < 2012);
  cast('legends-leads', 'legends', 'Name the lead of a pre-2010 action anime.', 'Main character, older battle show.', (item) => hasGenre(item, 'Action') && (item.year ?? 9999) < 2010);

  shows('ghibli-films', 'ghibli', 'Name a Studio Ghibli film.', 'Only Ghibli. Every film in the catalog counts.', (item) => studio(item, /ghibli/i));
  cast('ghibli-cast', 'ghibli', 'Name a character from a Studio Ghibli film.', 'Leads and companions from the Ghibli films here.', (item) => studio(item, /ghibli/i));
  shows('ghibli-movies', 'ghibli', 'Name an anime movie.', 'Any feature in the catalog, Ghibli or not.', (item) => item.format === 'MOVIE');
  shows('ghibli-fantasy-films', 'ghibli', 'Name a fantasy anime film.', 'A movie, and fantasy is one of the genres.', (item) => item.format === 'MOVIE' && hasGenre(item, 'Fantasy'));
  shows('ghibli-old-films', 'ghibli', 'Name an anime film from before 2010.', 'Older features.', (item) => item.format === 'MOVIE' && (item.year ?? 9999) < 2010);
  shows('ghibli-kyoani', 'ghibli', 'Name a Kyoto Animation series or film.', 'TV or movie, as long as it is KyoAni.', (item) => studio(item, /kyoto animation/i));

  shows('isekai-all', 'isekai', 'Name an isekai anime.', 'The lead is dropped into another world.', (item) => hasTag(item, 'Isekai') || hasGenre(item, 'Isekai'));
  shows('isekai-recent', 'isekai', 'Name an isekai from 2018 or later.', 'The recent wave.', (item) => hasTag(item, 'Isekai') && (item.year ?? 0) >= 2018);
  shows('isekai-comedy', 'isekai', 'Name an isekai that is also a comedy.', 'Another world, played for laughs.', (item) => hasTag(item, 'Isekai') && hasGenre(item, 'Comedy'));
  shows('isekai-fantasy', 'isekai', 'Name a fantasy anime that is not an isekai.', 'Magic or another realm, but the lead already belongs there.', (item) => hasGenre(item, 'Fantasy') && !hasTag(item, 'Isekai'));
  shows('isekai-magic', 'isekai', 'Name an anime where magic is a core tag.', 'Spellcraft is part of the premise.', (item) => hasTag(item, 'Magic'));
  cast('isekai-leads', 'isekai', 'Name the lead of an isekai.', 'The person who woke up somewhere else.', (item) => hasTag(item, 'Isekai'));

  shows('romance-all', 'romance', 'Name a romance anime.', 'The relationship is the point of the show.', (item) => hasGenre(item, 'Romance'));
  shows('romance-comedy', 'romance', 'Name a romantic comedy.', 'Romance and comedy, both listed.', (item) => hasGenre(item, 'Romance') && hasGenre(item, 'Comedy'));
  shows('romance-school', 'romance', 'Name a school romance.', 'Romance, and the story sits at a school.', (item) => hasGenre(item, 'Romance') && hasTag(item, 'School'));
  shows('romance-slice', 'romance', 'Name a slice-of-life anime.', 'Quiet days, clubs, seasons, or a town.', (item) => hasGenre(item, 'Slice of Life'));
  cast('romance-leads', 'romance', 'Name the lead of a romance anime.', 'The person the love story follows.', (item) => hasGenre(item, 'Romance'));
  shows('romance-recent', 'romance', 'Name a romance from 2016 or later.', 'A newer courtship.', (item) => hasGenre(item, 'Romance') && (item.year ?? 0) >= 2016);

  shows('seinen-tag', 'seinen', 'Name a seinen anime.', 'Tagged seinen in the catalog.', (item) => hasTag(item, 'Seinen'));
  shows('seinen-psych', 'seinen', 'Name a psychological anime.', 'The mind game is the point. Thriller, mystery, or a slow unravel.', (item) => hasGenre(item, 'Psychological') || hasTag(item, 'Psychological'));
  shows('seinen-mystery', 'seinen', 'Name a mystery anime.', 'A case, a secret, or a puzzle.', (item) => hasGenre(item, 'Mystery'));
  shows('seinen-thriller', 'seinen', 'Name a thriller or horror anime.', 'Either genre counts.', (item) => hasGenre(item, 'Thriller') || hasGenre(item, 'Horror'));
  shows('seinen-classic', 'seinen', 'Name an anime that premiered before 2005.', 'A real classic, any genre.', (item) => (item.year ?? 9999) < 2005);
  shows('seinen-drama', 'seinen', 'Name a drama that premiered before 2015 and is not a comedy.', 'Straight drama, older than the current wave.', (item) => hasGenre(item, 'Drama') && !hasGenre(item, 'Comedy') && (item.year ?? 9999) < 2015);

  shows('villain-anti', 'villains', 'Name an anime about an anti-hero.', 'The catalog tags it Anti-Hero.', (item) => hasTag(item, 'Anti-Hero'));
  shows('villain-demons', 'villains', 'Name an anime where demons are part of the premise.', 'Demons tag.', (item) => hasTag(item, 'Demons'));
  shows('villain-revenge', 'villains', 'Name a revenge anime.', 'Revenge is the engine of the story.', (item) => hasTag(item, 'Revenge') || hasGenre(item, 'Revenge'));
  shows('villain-horror', 'villains', 'Name a horror anime.', 'Horror genre.', (item) => hasGenre(item, 'Horror'));
  shows('villain-gore', 'villains', 'Name an anime the catalog tags as gore.', 'Not just action. Gore specifically.', (item) => hasTag(item, 'Gore'));
  cast('villain-leads', 'villains', 'Name a lead from an anti-hero, demon, or revenge series.', 'Main character of one of those shows.', (item) => hasTag(item, 'Anti-Hero') || hasTag(item, 'Demons') || hasTag(item, 'Revenge'));

  shows('craft-mappa', 'craft', 'Name a MAPPA anime.', 'Studio credit: MAPPA.', (item) => studio(item, /^mappa$/i));
  shows('craft-bones', 'craft', 'Name a Bones anime.', 'Studio credit: Bones.', (item) => studio(item, /^bones$/i));
  shows('craft-kyoani', 'craft', 'Name a Kyoto Animation anime.', 'Studio credit: Kyoto Animation.', (item) => studio(item, /kyoto animation/i));
  shows('craft-madhouse', 'craft', 'Name a Studio Madhouse anime.', 'The studio credit is Madhouse.', (item) => studio(item, /madhouse/i));
  shows('craft-ufotable', 'craft', 'Name a ufotable anime.', 'Studio credit: ufotable.', (item) => studio(item, /ufotable/i));
  shows('craft-wit', 'craft', 'Name a WIT STUDIO anime.', 'Studio credit: WIT STUDIO.', (item) => studio(item, /wit studio/i));
  shows('craft-a1', 'craft', 'Name an A-1 Pictures anime.', 'Studio credit: A-1 Pictures.', (item) => studio(item, /a-1 pictures/i));
  shows('craft-shaft', 'craft', 'Name a Shaft anime.', 'Studio credit: Shaft.', (item) => studio(item, /^shaft$/i));
  cast('craft-swords', 'craft', 'Name a character from a swordplay anime.', 'Anyone in a show tagged Swordplay.', (item) => hasTag(item, 'Swordplay'));

  shows('openings-music', 'openings', 'Name a music or band anime.', 'Idols, bands, or a show that lives in the music genre.', (item) => hasGenre(item, 'Music') || hasTag(item, 'Music') || hasTag(item, 'Band') || hasTag(item, 'Idol'));
  shows('openings-club', 'openings', 'Name a school-club anime.', 'Band, sports club, or any school club tag.', (item) => hasTag(item, 'School Club'));
  shows('openings-2010s', 'openings', 'Name a fan-favorite anime from the 2010s.', 'Premiered that decade. Rarer picks are the less-favorited ones.', (item) => (item.year ?? 0) >= 2010 && (item.year ?? 9999) <= 2019);
  shows('openings-favorites', 'openings', 'Name an anime people would recognize from the opening alone.', 'The whole catalog. The biggest favorites are the shallow answers.', () => true);
  shows('openings-theme', 'openings', 'Name an anime tagged around music, idols, or a band.', 'Music genre or a music-ish tag.', (item) => hasGenre(item, 'Music') || item.tags.some((tag) => /music|idol|band/i.test(tag)));
  cast('openings-performers', 'openings', 'Name a character from a music or school-club anime.', 'Someone who would actually be in the theme.', (item) => hasGenre(item, 'Music') || hasTag(item, 'School Club'));

  return prompts;
}

export function catalogAnswerForms(anime: Anime[]): Set<string> {
  const forms = new Set<string>();
  const add = (value: string | null | undefined) => {
    const key = value ? normalize(value.replace(/\(.*?\)/g, '')) : '';
    if (key) forms.add(key);
  };
  for (const show of anime) {
    add(show.titles.english);
    add(show.titles.romaji);
    add(show.titles.native);
    for (const alias of show.aliases) add(alias);
    for (const character of show.characters) {
      add(character.name);
      add(character.native);
      const parts = character.name.trim().split(/\s+/);
      if (parts.length === 2) add(`${parts[1]} ${parts[0]}`);
      for (const alias of character.aliases) add(alias);
    }
  }
  return forms;
}
