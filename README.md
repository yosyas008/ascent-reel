# Ascent Reel

An anime guessing arcade in one TypeScript app: Anidle deduction, screenshot / character / opening / ending rounds, rare-answer Krillion climbs, and real-time multiplayer. No API keys.

## Play

```bash
npm install
npm run dev
```

Open the Vite URL. The API and WebSocket stay on port 8787 and are proxied in development.

```bash
npm test
npm run build
npm start
```

`npm start` serves the built client and the API. The process reads `PORT` (8787 locally) and listens on `0.0.0.0`. `GET /health` returns 200.

## Render

`render.yaml` is a free Node web service. Connect the repo on Render and apply the blueprint. The build is `npm install --include=dev && npm run build` so Vite is installed even when Render sets `NODE_ENV=production`. The start command is `npm start`. Multiplayer connects to the same origin with `wss://` on HTTPS.

## What is in the box

- **Anidle** daily, unlimited easy, and unlimited hard. Easy draws from the most-favorited titles and opens tags, a synopsis line, and a blurred cover within five guesses. Hard uses the rest of the catalog and holds the first hint until guess 12.
- **Classic** screenshot, character, opening, and ending rounds, each with daily / easy / hard. Theme audio is proxied from the public AnimeThemes CDN. If a track is missing, the round says so and can be skipped.
- **Krillion** daily ascent, unlimited, and category play. Answers score 10m–1,000m. A seven-prompt run tops out at 7,000m.
- **Multiplayer** rooms with a short code, ready check, shared mysteries, live progress, round reveals, and rematch.

The seed catalog is `data/anime.json` (AniList, no key) plus `data/themes.json`. Rebuild it with `npm run dataset`. Daily streaks live in `localStorage`.

## Tests

`npm test` covers Anidle comparison and range narrowing, Krillion fuzzy matching and rarity tiers, the prompt bank, and multiplayer room transitions.
