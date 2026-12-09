import { test, expect } from '@playwright/test';
import { seedV2, snapshot } from '../fixture-v2.js';

const SEED_URL = '/__seed';
// A blank page on the same origin, so we can create the old v2 database before the app ever opens it.
async function openBlank(page) {
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto(SEED_URL);
}
const run = (page, fn) => page.evaluate(`(${fn.toString()})(indexedDB)`);

function watch(page) {
  const errors = []; const external = []; const failed = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:4173')) external.push(r.url()); });
  page.on('requestfailed', (r) => failed.push(r.url()));
  return { errors, external, failed };
}

test('1. old v2 data moves to v3 with every record and byte kept', async ({ page }) => {
  await openBlank(page);
  const seeded = await run(page, seedV2);
  const before = await run(page, snapshot);
  const w = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Who is signing?' })).toBeVisible();
  await expect(page.getByText('Demo Student A')).toBeVisible();
  await expect(page.getByText('Demo Student B')).toBeVisible();
  const after = await run(page, snapshot);
  expect(after.version).toBe(3);
  expect(after.counts).toEqual(seeded.counts);
  expect(after.mediaBytes).toEqual(seeded.mediaBytes);
  expect(after.mediaSums).toEqual(before.mediaSums);
  expect(after.kv.schemaMeta.migratedFrom).toBe(2);
  expect(w.errors).toEqual([]);
});

test('2. migrated words, versions and settings show in the app', async ({ page }) => {
  await openBlank(page);
  await run(page, seedV2);
  await page.goto('/');
  await page.getByText('Demo Student A').click();
  await page.getByRole('button', { name: 'My Dictionary' }).click();
  await expect(page.getByRole('button', { name: 'apple' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'more' })).toBeVisible();
  // per-student prefs carried over: Demo Student A had text size "large"
  await expect(page.locator('html')).toHaveClass(/fs-large/);
  // Settings (PIN from the old app still works) shows what was moved
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.locator('input.bigin').fill('1234');
  await page.locator('input.bigin').press('Enter');
  await page.getByRole('button', { name: /^Settings/ }).click();
  await expect(page.locator('#schemaState')).toContainText('Moved from the old app');
  await expect(page.locator('#schemaState')).toContainText('2 students, 3 words, 1 phrase, 8 pictures and videos, 1 tracking entry');
});

test('3. works offline after the first visit, with bundled fonts', async ({ page, context, browserName }) => {
  await openBlank(page);
  await run(page, seedV2);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  // Everything the app needs must be in the offline cache: the page, scripts, styles and both fonts.
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) urls.push(new URL(r.url).pathname);
    return urls;
  });
  expect(cached).toContain('/index.html');
  expect(cached.some((u) => /\/assets\/index-.*\.js$/.test(u))).toBe(true);
  expect(cached.some((u) => /\/assets\/index-.*\.css$/.test(u))).toBe(true);
  expect(cached.some((u) => /atkinson-hyperlegible-latin-400/.test(u))).toBe(true);
  expect(cached.some((u) => /fredoka-latin-600/.test(u))).toBe(true);
  // Playwright's WebKit cannot load pages from a service worker while set offline
  // (its network emulation sits in front of the worker). The real-iPad Airplane Mode
  // check covers Safari; Chromium does the full offline reload here.
  test.skip(browserName === 'webkit', 'offline navigation is checked on a real iPad');
  await context.setOffline(true);
  const w = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Who is signing?' })).toBeVisible();
  // load both fonts from the offline cache (a face only loads once text uses it)
  const fonts = await page.evaluate(async () => [(await document.fonts.load('16px "Atkinson Hyperlegible"')).length > 0, (await document.fonts.load('600 16px "Fredoka"')).length > 0]);
  expect(fonts).toEqual([true, true]);
  expect(w.failed).toEqual([]);
  expect(w.errors).toEqual([]);
  await page.getByText('Demo Student A').click();
  await page.getByRole('button', { name: 'My Dictionary' }).click();
  await expect(page.getByRole('button', { name: 'apple' })).toBeVisible();
});

test('4. a brand-new device starts at v3 with no errors', async ({ page }) => {
  const w = watch(page);
  await page.goto('/');
  await expect(page.locator('#app')).not.toBeEmpty();
  const s = await run(page, snapshot);
  expect(s.version).toBe(3);
  expect(s.kv.schemaMeta.migratedFrom).toBeNull();
  expect(w.errors).toEqual([]);
});

test('5. reloading again creates no duplicates and keeps the first note', async ({ page }) => {
  await openBlank(page);
  await run(page, seedV2);
  await page.goto('/');
  await expect(page.getByText('Demo Student A')).toBeVisible();
  const first = await run(page, snapshot);
  await page.reload(); await page.reload();
  await expect(page.getByText('Demo Student A')).toBeVisible();
  const again = await run(page, snapshot);
  expect(again).toEqual(first);
});

test('6. no outside requests at all (no Google Fonts, nothing leaves the device)', async ({ page }) => {
  const w = watch(page);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(w.external).toEqual([]);
});
