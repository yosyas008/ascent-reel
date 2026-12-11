import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import type { ReadableStream as WebStream } from 'node:stream/web';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { CATEGORIES } from '../shared/krillion';
import type { AnidleMode } from '../shared/types';
import { utcDate } from '../shared/text';
import { GameError, createArcade } from './arcade';
import { loadDataset, projectRoot } from './dataset';
import { attachSocket } from './socket';
import { loadThemes, themeUrl } from './themes';

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const root = projectRoot();
const app = express();
app.use(express.json({ limit: '32kb' }));

function playDate(value: unknown): string {
  if (process.env.ALLOW_DEBUG === '1' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return utcDate();
}

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function guessType(url: string): string {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.ogg')) return 'audio/ogg';
  if (clean.endsWith('.webm')) return 'video/webm';
  if (clean.endsWith('.mp3')) return 'audio/mpeg';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function mediaError(res: Response, status: number, message: string): void {
  res.status(status);
  res.setHeader('X-Media-Error', message);
  res.setHeader('cache-control', 'no-store');
  res.end();
}

async function fetchUpstream(url: string, headers: Record<string, string>): Promise<globalThis.Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const upstream = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
      if ((upstream.status === 503 || upstream.status === 429 || upstream.status === 502) && attempt < 2) {
        await upstream.body?.cancel().catch(() => undefined);
        await wait(250 * (attempt + 1));
        continue;
      }
      return upstream;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await wait(250 * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('upstream failed');
}

async function sendRemote(url: string, req: Request, res: Response): Promise<void> {
  const headers: Record<string, string> = { 'user-agent': UA, accept: '*/*' };
  if (req.headers.range) headers.range = req.headers.range;
  const upstream = await fetchUpstream(url, headers);
  if ((upstream.status < 200 || upstream.status >= 300) || !upstream.body) {
    await upstream.body?.cancel().catch(() => undefined);
    mediaError(res, 502, `upstream ${upstream.status || 'empty'}`);
    return;
  }
  res.status(upstream.status);
  res.setHeader('content-type', upstream.headers.get('content-type') || guessType(url));
  const length = upstream.headers.get('content-length');
  if (length) res.setHeader('content-length', length);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) res.setHeader('content-range', contentRange);
  res.setHeader('accept-ranges', upstream.headers.get('accept-ranges') || 'bytes');
  res.setHeader('cache-control', 'private, max-age=86400');
  const stream = Readable.fromWeb(upstream.body as WebStream);
  stream.on('error', () => {
    if (!res.writableEnded) res.destroy();
  });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

async function main(): Promise<void> {
  loadThemes(root);
  const data = await loadDataset(root);
  const arcade = createArcade(data);
  const server = createServer(app);
  const book = attachSocket(server, arcade);
  let openings = data.anime.filter((anime) => themeUrl(anime.id, 'opening')).length;
  let endings = data.anime.filter((anime) => themeUrl(anime.id, 'ending')).length;

  app.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/health', (_req, res) => {
    openings = data.anime.filter((anime) => themeUrl(anime.id, 'opening')).length;
    endings = data.anime.filter((anime) => themeUrl(anime.id, 'ending')).length;
    res.json({
      ok: true,
      anime: data.anime.length,
      anidle: data.easy.length + data.hard.length,
      easy: data.easy.length,
      hard: data.hard.length,
      openings,
      endings,
      prompts: data.prompts.length,
      categories: CATEGORIES.map((category) => ({ id: category.id, label: category.label })),
    });
  });

  app.get('/api/search', (req, res) => {
    const kind = req.query.kind === 'character' ? 'character' : req.query.kind === 'anidle' ? 'anidle' : 'anime';
    const limit = Number(req.query.limit || 8);
    res.json({ hits: arcade.search(String(req.query.q || ''), kind, limit) });
  });

  app.post(
    '/api/anidle/start',
    asyncRoute(async (req, res) => {
      const mode = req.body?.mode;
      if (mode !== 'daily' && mode !== 'easy' && mode !== 'hard') throw new GameError('Unknown Anidle mode.');
      res.json(arcade.startAnidle(mode as AnidleMode, playDate(req.body?.date)));
    }),
  );
  app.post(
    '/api/anidle/guess',
    asyncRoute(async (req, res) => {
      res.json(arcade.guessAnidle(String(req.body?.sessionId || ''), Number(req.body?.animeId)));
    }),
  );
  app.post(
    '/api/anidle/giveup',
    asyncRoute(async (req, res) => {
      res.json(arcade.giveUpAnidle(String(req.body?.sessionId || '')));
    }),
  );

  app.post(
    '/api/classic/start',
    asyncRoute(async (req, res) => {
      const mode = req.body?.mode;
      const variant = req.body?.variant;
      if (!['screenshot', 'character', 'opening', 'ending'].includes(mode)) throw new GameError('Unknown classic mode.');
      if (!['daily', 'easy', 'hard'].includes(variant)) throw new GameError('Unknown difficulty.');
      res.json(await arcade.startClassic(mode, variant, playDate(req.body?.date)));
    }),
  );
  app.post(
    '/api/classic/guess',
    asyncRoute(async (req, res) => {
      res.json(
        arcade.guessClassic(String(req.body?.sessionId || ''), {
          animeId: req.body?.animeId ? Number(req.body.animeId) : undefined,
          characterId: req.body?.characterId ? Number(req.body.characterId) : undefined,
          skip: Boolean(req.body?.skip),
          giveUp: Boolean(req.body?.giveUp),
        }),
      );
    }),
  );

  app.post(
    '/api/krillion/start',
    asyncRoute(async (req, res) => {
      const mode = req.body?.mode;
      if (mode !== 'daily' && mode !== 'unlimited' && mode !== 'category') throw new GameError('Unknown Krillion mode.');
      res.json(
        arcade.startKrillion({
          mode,
          category: typeof req.body?.category === 'string' ? req.body.category : 'mixed',
          untimed: Boolean(req.body?.untimed),
          date: playDate(req.body?.date),
        }),
      );
    }),
  );
  app.post(
    '/api/krillion/submit',
    asyncRoute(async (req, res) => {
      res.json(await arcade.submitKrillion(String(req.body?.sessionId || ''), String(req.body?.text || '')));
    }),
  );
  app.post(
    '/api/krillion/lock',
    asyncRoute(async (req, res) => {
      res.json(arcade.lockKrillion(String(req.body?.sessionId || '')));
    }),
  );

  app.get('/api/media/session/:id/cover', async (req, res) => {
    const media = arcade.sessionMedia(req.params.id);
    if (!media?.cover || !media.coverOpen) {
      mediaError(res, 404, 'cover closed');
      return;
    }
    try {
      await sendRemote(media.cover, req, res);
    } catch {
      mediaError(res, 502, 'cover failed');
    }
  });
  app.get('/api/media/session/:id/frame/:index', async (req, res) => {
    const media = arcade.sessionMedia(req.params.id);
    const url = media?.frames[Number(req.params.index)];
    if (!url) {
      mediaError(res, 404, 'frame missing');
      return;
    }
    try {
      await sendRemote(url, req, res);
    } catch {
      mediaError(res, 502, 'frame failed');
    }
  });
  app.get('/api/media/session/:id/audio', async (req, res) => {
    const media = arcade.sessionMedia(req.params.id);
    if (!media?.audio) {
      res.status(404).json({ error: 'No theme for this round' });
      return;
    }
    try {
      await sendRemote(media.audio, req, res);
    } catch {
      res.status(502).json({ error: 'Theme audio did not load' });
    }
  });

  app.get('/api/media/room/:code/frame/:index', async (req, res) => {
    const media = book.mediaOf(req.params.code.toUpperCase());
    const url = media?.secret?.frameUrls[Number(req.params.index)];
    if (!media || media.phase === 'lobby' || !url) {
      mediaError(res, 404, 'frame missing');
      return;
    }
    try {
      await sendRemote(url, req, res);
    } catch {
      mediaError(res, 502, 'frame failed');
    }
  });
  app.get('/api/media/room/:code/audio', async (req, res) => {
    const media = book.mediaOf(req.params.code.toUpperCase());
    const url = media?.secret?.audioUrl;
    if (!media || media.phase === 'lobby' || !url) {
      res.status(204).end();
      return;
    }
    try {
      await sendRemote(url, req, res);
    } catch {
      res.status(502).json({ error: 'Theme audio did not load' });
    }
  });
  app.get('/api/media/room/:code/cover', async (req, res) => {
    const code = req.params.code.toUpperCase();
    const media = book.mediaOf(code);
    const pid = String(req.query.pid || '');
    if (!media?.secret?.coverUrl || !pid) {
      mediaError(res, 404, 'cover closed');
      return;
    }
    try {
      const view = book.project(code, pid);
      if (!view.you.showCover && view.phase === 'playing') {
        mediaError(res, 404, 'cover closed');
        return;
      }
      await sendRemote(media.secret.coverUrl, req, res);
    } catch {
      mediaError(res, 502, 'cover failed');
    }
  });

  if (process.env.ALLOW_DEBUG === '1') {
    app.get('/api/debug/session/:id', (req, res) => {
      const info = arcade.debug(req.params.id);
      if (!info) {
        res.status(404).json({ error: 'missing' });
        return;
      }
      res.json(info);
    });
    app.get('/api/debug/room/:code', (req, res) => {
      const media = book.mediaOf(req.params.code.toUpperCase());
      if (!media?.secret) {
        res.status(404).json({ error: 'missing' });
        return;
      }
      const anime = media.secret.animeId ? data.byId.get(media.secret.animeId) : undefined;
      res.json({
        label: media.secret.label,
        title: anime ? anime.titles.english || anime.titles.romaji : null,
        animeId: media.secret.animeId ?? null,
        characterId: media.secret.characterId ?? null,
        answers: (media.secret.answers ?? []).map((answer) => answer.name),
      });
    });
  }

  if (process.env.NODE_ENV === 'production') {
    const dist = path.join(root, 'dist');
    app.use(express.static(dist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = error instanceof GameError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Something broke';
    if (status === 500) console.error(error);
    res.status(status).json({ error: message });
  });

  const port = Number(process.env.PORT || 8787);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Ascent Reel listening on ${port} (${data.anime.length} anime, ${data.prompts.length} prompts)`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
