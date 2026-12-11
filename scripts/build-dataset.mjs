/**
 * Pull a public AniList catalog and probe the AnimeThemes CDN for opening/ending files.
 * No API key. Writes data/anime.json and data/themes.json.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data');
const PAGES = 10;
const PER_PAGE = 50;

const QUERY = `query ($page: Int, $perPage: Int, $sort: [MediaSort]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage }
    media(type: ANIME, sort: $sort, isAdult: false) {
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
      tags { name rank isMediaSpoiler isGeneralSpoiler }
      coverImage { extraLarge large color }
      bannerImage
      description(asHtml: false)
      characters(perPage: 6, sort: [ROLE, FAVOURITES_DESC]) {
        edges { role node { id name { full native alternative } image { large } } }
      }
    }
  }
}`;

const BORING_TAGS = new Set([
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

const ALIAS_RULES = [
  [['attack on titan', 'shingeki no kyojin'], ['aot', 'snk']],
  [['fullmetal alchemist brotherhood'], ['fmab', 'fma brotherhood', 'fma b']],
  [['fullmetal alchemist'], ['fma']],
  [['jujutsu kaisen'], ['jjk']],
  [['chainsaw man'], ['csm']],
  [['boku no hero academia', 'my hero academia'], ['mha', 'bnha']],
  [['hunter x hunter'], ['hxh']],
  [['one punch man'], ['opm']],
  [['mob psycho 100'], ['mp100', 'mob psycho']],
  [['sword art online'], ['sao']],
  [['tokyo ghoul'], ['tg']],
  [['death note'], ['dn']],
  [['one piece'], ['op']],
  [['naruto shippuden', 'naruto shippuuden'], ['shippuden']],
  [['re zero'], ['rezero', 're:zero']],
  [['no game no life'], ['ngnl']],
  [['kono subarashii sekai ni shukufuku wo', 'konosuba'], ['konosuba']],
  [['steins gate'], ['sg', 'steins;gate']],
  [['neon genesis evangelion'], ['eva', 'nge']],
  [['cowboy bebop'], ['bebop']],
  [['sousou no frieren', 'frieren'], ['frieren']],
  [['oshi no ko'], ['onk']],
  [['bocchi the rock'], ['bocchi']],
  [['lycoris recoil'], ['lycoris']],
  [['cyberpunk edgerunners'], ['edgerunners']],
  [['vinland saga'], ['vinland']],
  [['kaguya sama'], ['kaguya', 'love is war']],
  [['shigatsu wa kimi no uso', 'your lie in april'], ['ylia']],
  [['kimetsu no yaiba', 'demon slayer'], ['kny', 'demon slayer']],
  [['code geass'], ['geass']],
  [['tensei shitara slime'], ['tensura', 'slime isekai']],
  [['mushoku tensei'], ['mushoku', 'jobless reincarnation']],
  [['tate no yuusha', 'shield hero'], ['shield hero']],
  [['dr stone'], ['dr. stone']],
  [['dungeon meshi', 'delicious in dungeon'], ['dungeon meshi']],
  [['jojo'], ['jojo', 'jjba']],
  [['spy x family'], ['spy family']],
  [['haikyuu', 'haikyu'], ['haikyuu']],
  [['kuroko no basket', 'kuroko no basuke'], ['knb']],
  [['boku dake ga inai machi', 'erased'], ['erased']],
  [['kimi no na wa', 'your name'], ['your name']],
  [['koe no katachi', 'a silent voice'], ['silent voice']],
  [['made in abyss'], ['mia']],
  [['psycho pass'], ['psycho-pass']],
  [['fate zero'], ['fate/zero']],
  [['kill la kill'], ['klk']],
  [['tengen toppa gurren lagann'], ['ttgl', 'gurren lagann']],
  [['that time i got reincarnated as a slime'], ['tensura']],
  [['the rising of the shield hero'], ['shield hero']],
  [['my teen romantic comedy snafu', 'yahari ore no seishun'], ['oregairu']],
  [['rascal does not dream of bunny girl senpai', 'seishun buta yarou'], ['bunny girl senpai', 'aobuta']],
  [['gotoubun no hanayome', 'the quintessential quintuplets'], ['qq', 'quints']],
  [['sono bisque doll', 'my dress up darling'], ['bisque', 'dress up darling']],
  [['kanojo okarishimasu', 'rent a girlfriend'], ['kanokari']],
  [['horimiya'], ['hori san']],
  [['violet evergarden'], ['violet']],
  [['clannad'], ['clannad']],
  [['toradora'], ['toradora']],
  [['angel beats'], ['angel beats']],
  [['anohana', 'ano hi mita hana'], ['anohana']],
  [['monster'], ['naoki urasawa monster']],
  [['berserk'], ['berserk']],
  [['ghost in the shell'], ['gits']],
  [['perfect blue'], ['perfect blue']],
  [['spirited away', 'sen to chihiro'], ['chihiro', 'spirited away']],
  [['howl no ugoku shiro', 'howl s moving castle'], ['howls', "howl's moving castle"]],
  [['tonari no totoro', 'my neighbor totoro'], ['totoro']],
  [['mononoke hime', 'princess mononoke'], ['mononoke']],
  [['majo no takkyuubin', 'kiki s delivery service'], ['kiki']],
  [['hotaru no haka', 'grave of the fireflies'], ['grave of the fireflies']],
  [['kaze no tani no nausicaa', 'nausicaa'], ['nausicaa']],
  [['tenkuu no shiro laputa', 'castle in the sky'], ['laputa']],
  [['dragon ball z'], ['dbz']],
  [['dragon ball super'], ['dbs']],
  [['yu yu hakusho'], ['yyh']],
  [['fullmetal'], ['fma']],
  [['black clover'], ['black clover']],
  [['fairy tail'], ['fairy tail']],
  [['nanatsu no taizai', 'seven deadly sins'], ['sds', '7ds']],
  [['enen no shouboutai', 'fire force'], ['fire force']],
  [['blue lock'], ['bluelock']],
  [['jujutsu kaisen'], ['jjk']],
  [['dandadan'], ['dandadan']],
  [['kaijuu 8 gou', 'kaiju no 8'], ['kaiju no 8']],
  [['solo leveling'], ['solo leveling']],
  [['oshi no ko'], ['oshi no ko']],
  [['frieren'], ['frieren']],
  [['apotohecary', 'kusuriya no hitorigoto', 'the apothecary diaries'], ['apothecary']],
  [['gintama'], ['gintama']],
  [['detective conan', 'meitantei conan', 'case closed'], ['conan', 'case closed']],
  [['pokemon'], ['pokemon']],
  [['digimon'], ['digimon']],
  [['yu gi oh'], ['yugioh', 'ygo']],
  [['assassination classroom', 'ansatsu kyoushitsu'], ['ansatsu', 'koro sensei']],
  [['dr stone'], ['dr stone']],
  [['ranking of kings', 'ousama ranking'], ['ousama ranking']],
  [['odd taxi'], ['oddtaxi']],
  [['cyberpunk'], ['edgerunners']],
  [['arcane'], ['arcane']],
  [['pluto'], ['pluto']],
  [['monster'], ['monster']],
  [['vinland'], ['vinland']],
  [['attack on titan season', 'shingeki no kyojin season'], ['aot']],
  [['demon slayer', 'kimetsu'], ['kny']],
  [['my hero academia'], ['mha', 'bnha']],
  [['chainsaw man'], ['csm']],
  [['spy x family'], ['spyxfamily']],
  [['jojo no kimyou'], ['jojo', 'jjba']],
  [['hunter hunter', 'hunter x hunter'], ['hxh']],
  [['code geass'], ['geass']],
  [['steins gate'], ['steins gate']],
  [['re zero kara'], ['rezero']],
  [['kaguya sama wa kokurasetai'], ['kaguya sama']],
  [['horimiya'], ['horimiya']],
  [['violet evergarden'], ['violet evergarden']],
  [['made in abyss'], ['made in abyss']],
  [['mushoku tensei'], ['mushoku tensei']],
  [['tensei shitara slime datta ken'], ['tensura']],
  [['tate no yuusha no nariagari'], ['shield hero']],
  [['kimi no na wa'], ['kimi no na wa']],
  [['koe no katachi'], ['koe no katachi']],
  [['sen to chihiro no kamikakushi'], ['spirited away']],
  [['howl no ugoku shiro'], ['howl']],
  [['mononoke hime'], ['princess mononoke']],
  [['cowboy bebop'], ['bebop']],
  [['neon genesis evangelion'], ['evangelion']],
  [['tengen toppa gurren lagann'], ['gurren lagann']],
  [['kill la kill'], ['kill la kill']],
  [['one punch man'], ['one punch']],
  [['mob psycho'], ['mob']],
  [['death note'], ['death note']],
  [['fullmetal alchemist'], ['fullmetal']],
  [['shingeki no kyojin'], ['attack on titan']],
  [['boku no hero academia'], ['my hero academia']],
  [['kimetsu no yaiba'], ['demon slayer']],
  [['sousou no frieren'], ['frieren beyond journeys end', "frieren: beyond journey's end"]],
];

const SLUG_OVERRIDES = [
  ['shingeki no kyojin', ['ShingekiNoKyojin']],
  ['death note', ['DeathNote']],
  ['fullmetal alchemist brotherhood', ['FullmetalAlchemistBrotherhood']],
  ['hunter x hunter 2011', ['HunterXHunter2011', 'HunterxHunter2011']],
  ['hunter x hunter', ['HunterXHunter']],
  ['one piece', ['OnePiece']],
  ['naruto', ['Naruto']],
  ['bleach', ['Bleach']],
  ['kimetsu no yaiba', ['KimetsuNoYaiba']],
  ['jujutsu kaisen', ['JujutsuKaisen']],
  ['boku no hero academia', ['BokuNoHeroAcademia']],
  ['spy x family', ['SpyXFamily']],
  ['chainsaw man', ['ChainsawMan']],
  ['one punch man', ['OnePunchMan']],
  ['mob psycho 100', ['MobPsycho100']],
  ['steins gate', ['SteinsGate']],
  ['re zero', ['ReZeroKaraHajimeruIsekaiSeikatsu', 'ReZero']],
  ['no game no life', ['NoGameNoLife']],
  ['kono subarashii', ['KonoSubarashiiSekaiNiShukufukuWo', 'KonoSubarashii']],
  ['sword art online', ['SwordArtOnline']],
  ['tokyo ghoul', ['TokyoGhoul']],
  ['code geass', ['CodeGeassHangyakuNoLelouch', 'CodeGeass']],
  ['cowboy bebop', ['CowboyBebop']],
  ['neon genesis evangelion', ['NeonGenesisEvangelion']],
  ['sousou no frieren', ['SousouNoFrieren']],
  ['oshi no ko', ['OshiNoKo']],
  ['bocchi the rock', ['BocchiTheRock']],
  ['lycoris recoil', ['LycorisRecoil']],
  ['cyberpunk edgerunners', ['CyberpunkEdgerunners']],
  ['vinland saga', ['VinlandSaga']],
  ['kaguya sama', ['KaguyaSamaWaKokurasetai', 'KaguyaSama']],
  ['horimiya', ['Horimiya']],
  ['violet evergarden', ['VioletEvergarden']],
  ['clannad', ['Clannad']],
  ['toradora', ['Toradora']],
  ['shigatsu wa kimi no uso', ['ShigatsuWaKimiNoUso']],
  ['angel beats', ['AngelBeats']],
  ['psycho pass', ['PsychoPass']],
  ['fate zero', ['FateZero']],
  ['made in abyss', ['MadeInAbyss']],
  ['tensei shitara slime', ['TenseiShitaraSlimeDattaKen']],
  ['dr stone', ['DrStone']],
  ['dungeon meshi', ['DungeonMeshi']],
  ['odd taxi', ['OddTaxi']],
  ['ousama ranking', ['OusamaRanking']],
  ['jojo no kimyou na bouken', ['JoJoNoKimyouNaBouken', 'JoJosBizarreAdventure']],
  ['kimi no na wa', ['KimiNoNaWa']],
  ['howl no ugoku shiro', ['HowlNoUgokuShiro']],
  ['sen to chihiro', ['SenToChihiroNoKamikakushi']],
  ['mononoke hime', ['MononokeHime']],
  ['cowboy bebop', ['CowboyBebop']],
  ['kill la kill', ['KillLaKill']],
  ['tengen toppa gurren lagann', ['TengenToppaGurrenLagann']],
  ['mob psycho', ['MobPsycho100']],
  ['your lie in april', ['ShigatsuWaKimiNoUso']],
  ['demon slayer', ['KimetsuNoYaiba']],
  ['my hero academia', ['BokuNoHeroAcademia']],
  ['attack on titan', ['ShingekiNoKyojin']],
  ['frieren', ['SousouNoFrieren']],
];

function norm(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/×/g, 'x')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function anilist(page, sort) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { page, perPage: PER_PAGE, sort } }),
    });
    if (res.status === 429) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors).slice(0, 300));
    return json.data.Page;
  }
  throw new Error('AniList rate limit');
}

function cleanSynopsis(raw) {
  if (!raw) return '';
  const text = raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/~![\s\S]*?!~/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= 280) return text;
  return `${text.slice(0, 277).replace(/\s+\S*$/, '')}…`;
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

function extraAliases(titles) {
  const blobs = titles.map(norm).filter(Boolean);
  const found = new Set();
  for (const [keys, aliases] of ALIAS_RULES) {
    const hit = keys.some((key) => {
      const needle = norm(key);
      if (!needle) return false;
      return blobs.some((blob) => blob === needle || (needle.length >= 8 && blob.includes(needle)));
    });
    if (hit) aliases.forEach((alias) => found.add(alias));
  }
  return [...found];
}

function mapMedia(media) {
  const genres = media.genres || [];
  if (genres.includes('Hentai')) return null;
  if (!['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'].includes(media.format)) return null;
  const romaji = media.title?.romaji || media.title?.english || '';
  if (!romaji) return null;
  const year = media.seasonYear || media.startDate?.year || null;
  const season = seasonFrom(media);
  let episodes = media.episodes;
  if (media.format === 'MOVIE') episodes = episodes || 1;
  const score = media.averageScore ?? null;
  const studios = (media.studios?.nodes || []).map((node) => node.name).filter(Boolean).slice(0, 3);
  const tags = (media.tags || [])
    .filter((tag) => !tag.isMediaSpoiler && !tag.isGeneralSpoiler && tag.rank >= 55 && !BORING_TAGS.has(tag.name))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 5)
    .map((tag) => tag.name);
  const synonyms = (media.synonyms || [])
    .filter((syn) => /[A-Za-z]/.test(syn) && syn.length <= 32)
    .slice(0, 8);
  const aliases = [...new Set([...synonyms, ...extraAliases([romaji, media.title?.english, media.title?.native])])].slice(0, 12);
  const characters = (media.characters?.edges || [])
    .filter((edge) => edge?.node?.name?.full && (edge.role === 'MAIN' || edge.role === 'SUPPORTING'))
    .slice(0, 4)
    .map((edge) => ({
      id: edge.node.id,
      name: edge.node.name.full,
      native: edge.node.name.native || '',
      aliases: (edge.node.name.alternative || []).filter((name) => name && name.length <= 40).slice(0, 4),
      role: edge.role,
      image: edge.node.image?.large || null,
    }));
  const anidle = Boolean(year && season && episodes && score && studios.length && genres.length);
  return {
    id: media.id,
    titles: {
      romaji,
      english: media.title?.english || null,
      native: media.title?.native || null,
    },
    aliases,
    format: media.format,
    season,
    year,
    episodes: episodes ?? null,
    score,
    popularity: media.popularity || 0,
    favourites: media.favourites || 0,
    studios,
    genres,
    tags,
    cover: media.coverImage?.extraLarge || media.coverImage?.large || null,
    banner: media.bannerImage || null,
    color: media.coverImage?.color || null,
    synopsis: cleanSynopsis(media.description),
    characters,
    anidle,
  };
}

function pascal(input) {
  const words = String(input)
    .replace(/×/g, ' x ')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '';
  return words
    .map((word) => (/^\d+$/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join('');
}

function slugCandidates(anime) {
  const titles = [anime.titles.romaji, anime.titles.english].filter(Boolean);
  const blobs = titles.map(norm);
  const slugs = [];
  for (const [key, extras] of SLUG_OVERRIDES) {
    const needle = norm(key);
    if (blobs.some((blob) => blob === needle || blob.startsWith(`${needle} `) || (needle.length >= 8 && blob.includes(needle)))) {
      slugs.push(...extras);
    }
  }
  for (const title of titles) {
    slugs.push(pascal(title));
    slugs.push(pascal(title.split(/\s+[-–—]\s+|[:~]/)[0]));
    slugs.push(pascal(title.replace(/\(.*?\)/g, '')));
  }
  return [...new Set(slugs.filter((slug) => slug.length >= 3 && slug.length <= 90))];
}

const THEME_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function headTrack(slug, suffix) {
  const targets = [
    [`https://a.animethemes.moe/${slug}-${suffix}.ogg`, 'audio'],
    [`https://v.animethemes.moe/${slug}-${suffix}.webm`, 'video'],
  ];
  for (const [url, kind] of targets) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { 'user-agent': THEME_UA, range: 'bytes=0-16' },
        signal: AbortSignal.timeout(5000),
      });
      const type = res.headers.get('content-type') || '';
      if ((res.status === 200 || res.status === 206) && (type.includes('audio') || type.includes('video') || type.includes('ogg'))) {
        return { url, kind };
      }
    } catch {
      /* try the next host */
    }
  }
  return null;
}

async function probeThemes(anime) {
  const slugs = slugCandidates(anime).slice(0, 4);
  let opening = null;
  let ending = null;
  for (const slug of slugs) {
    if (!opening) opening = await headTrack(slug, 'OP1');
    if (!ending) ending = await headTrack(slug, 'ED1');
    if (opening && ending) break;
  }
  return { openings: opening ? [opening] : [], endings: ending ? [ending] : [] };
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: limit }, () => worker()));
  return out;
}

async function writeThemes(anime) {
  const themes = {};
  let done = 0;
  await mapPool(anime, 8, async (item) => {
    const pack = await probeThemes(item);
    if (pack.openings.length || pack.endings.length) themes[item.id] = pack;
    done += 1;
    if (done % 25 === 0) console.log(`themes ${done}/${anime.length} hits ${Object.keys(themes).length}`);
  });
  await writeFile(path.join(OUT, 'themes.json'), JSON.stringify(themes));
  const openings = Object.values(themes).filter((pack) => pack.openings.length).length;
  const endings = Object.values(themes).filter((pack) => pack.endings.length).length;
  console.log(`themes stored ${Object.keys(themes).length} openings ${openings} endings ${endings}`);
}

async function main() {
  if (process.argv.includes('--themes-only')) {
    const anime = JSON.parse(await readFile(path.join(OUT, 'anime.json'), 'utf8'));
    await writeThemes(anime);
    return;
  }
  const byId = new Map();
  for (let page = 1; page <= PAGES; page += 1) {
    const result = await anilist(page, ['POPULARITY_DESC']);
    for (const media of result.media) {
      const anime = mapMedia(media);
      if (anime) byId.set(anime.id, anime);
    }
    console.log(`popularity page ${page}: ${byId.size} anime`);
    if (!result.pageInfo.hasNextPage) break;
    await sleep(800);
  }
  const trending = await anilist(1, ['TRENDING_DESC']);
  for (const media of trending.media) {
    const anime = mapMedia(media);
    if (anime && !byId.has(anime.id)) byId.set(anime.id, anime);
  }
  const anime = [...byId.values()].sort((a, b) => b.favourites - a.favourites);
  await mkdir(OUT, { recursive: true });
  await writeFile(path.join(OUT, 'anime.json'), JSON.stringify(anime));
  console.log(`wrote ${anime.length} anime, anidle ${anime.filter((item) => item.anidle).length}`);

  await writeThemes(anime);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
