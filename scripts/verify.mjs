import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.env.APP_URL || 'http://127.0.0.1:8787';
const shots = '/tmp/ascent-shots';
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const failures = [];

async function shot(name) {
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

function note(error) {
  failures.push(error instanceof Error ? error.message : String(error));
  console.error('FAIL', failures.at(-1));
}

async function debug(sessionId) {
  const response = await page.request.get(`${base}/api/debug/session/${sessionId}`);
  if (!response.ok()) throw new Error(`debug ${response.status()}`);
  return response.json();
}

try {
  await page.goto(base);
  await page.getByTestId('catalog-count').waitFor({ timeout: 15000 });
  const catalog = await page.getByTestId('catalog-count').innerText();
  if (!catalog.includes('anime')) throw new Error('catalog missing');
  console.log('home', catalog.replace(/\s+/g, ' ').trim());
  await shot('home');

  await page.getByTestId('mode-anidle-easy').click();
  await page.getByTestId('search-input').waitFor();
  await page.getByTestId('mystery-year').waitFor();
  const yearBefore = await page.getByTestId('mystery-year').innerText();
  await page.getByTestId('search-input').fill('naruto');
  await page.getByTestId('search-option').first().click();
  await page.getByTestId('guess-row').first().waitFor();
  const yearAfter = await page.getByTestId('mystery-year').innerText();
  console.log('anidle easy range', yearBefore, '->', yearAfter);
  const sessionId = new URL(page.url()).pathname;
  const anidleId = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).find((name) => name.includes('/api/anidle')) || '');
  console.log('anidle resource hint', anidleId.slice(0, 80));
  await shot('anidle-easy');

  await page.goto(`${base}/anidle/hard`);
  await page.getByText('guess 12').waitFor();
  console.log('anidle hard hint visible');

  await page.goto(`${base}/krillion`);
  await page.getByRole('button', { name: 'Unlimited' }).click();
  await page.getByTestId('untimed-toggle').check();
  await page.getByRole('button', { name: 'Start the climb' }).click();
  await page.getByTestId('krillion-prompt').waitFor();
  const prompt = await page.getByTestId('krillion-prompt').innerText();
  console.log('krillion', prompt);
  await page.getByTestId('krillion-input').fill('zzzznotreal');
  await page.getByTestId('krillion-submit').click();
  await page.getByTestId('krillion-prompt').waitFor();
  if ((await page.getByTestId('krillion-meters').innerText()).includes('NaN')) throw new Error('bad meters');
  await shot('krillion');

  await page.goto(`${base}/classic/screenshot`);
  await page.getByTestId('classic-stage').waitFor();
  const image = page.locator('.frames img').first();
  await image.waitFor();
  await page.waitForFunction(() => {
    const img = document.querySelector('.frames img');
    return img && img.complete && img.naturalWidth > 20;
  });
  console.log('screenshot loaded');
  await shot('screenshot');

  await page.goto(`${base}/classic/character`);
  await page.getByTestId('classic-stage').waitFor();
  await page.getByTestId('search-input').fill('a');
  await page.getByTestId('search-option').first().waitFor();
  console.log('character search works');

  await page.goto(`${base}/classic/opening`);
  await page.getByTestId('classic-audio').waitFor();
  console.log('opening stage', await page.getByTestId('classic-audio').innerText());
  await page.goto(`${base}/classic/ending`);
  await page.getByTestId('classic-audio').waitFor();
  console.log('ending stage ready');

  const host = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const hostPage = await host.newPage();
  const guestPage = await guest.newPage();
  await hostPage.goto(`${base}/play`);
  await hostPage.getByTestId('display-name').fill('Yosyas');
  await hostPage.getByTestId('create-room').click();
  await hostPage.getByTestId('room-code').waitFor();
  const code = (await hostPage.getByTestId('room-code').innerText()).trim();
  console.log('room', code);
  await guestPage.goto(`${base}/play`);
  await guestPage.getByTestId('display-name').fill('Rin');
  await guestPage.getByTestId('join-code').fill(code);
  await guestPage.getByTestId('join-room').click();
  await guestPage.getByTestId('room-code').waitFor();
  await hostPage.getByTestId('ready-button').click();
  await guestPage.getByTestId('ready-button').click();
  await hostPage.getByTestId('start-match').click();
  await hostPage.getByTestId('round-prompt').waitFor({ timeout: 15000 });
  await guestPage.getByTestId('round-prompt').waitFor({ timeout: 15000 });
  const hostPrompt = await hostPage.getByTestId('round-prompt').innerText();
  const guestPrompt = await guestPage.getByTestId('round-prompt').innerText();
  if (hostPrompt !== guestPrompt) throw new Error(`prompt mismatch ${hostPrompt} vs ${guestPrompt}`);
  console.log('shared round', hostPrompt);
  await hostPage.getByTestId('search-input').fill('death note');
  await hostPage.getByTestId('search-option').first().click();
  await guestPage.getByText('1 guesses').first().waitFor({ timeout: 10000 });
  console.log('guest sees host progress');
  await hostPage.screenshot({ path: `${shots}/multiplayer-host.png` });
  await guestPage.screenshot({ path: `${shots}/multiplayer-guest.png` });
  await host.close();
  await guest.close();
  console.log('VERIFY OK');
} catch (error) {
  note(error);
  await shot('failure').catch(() => {});
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
