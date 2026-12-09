import { test, expect } from '@playwright/test';

test('version file is served fresh and is not in the offline copy', async ({ page, request }) => {
  const r = await request.get('/version.json');
  expect(r.ok()).toBeTruthy();
  expect((await r.json()).build).toMatch(/^\d{14}$/);
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).not.toContain('version.json');
});

test('a stuck old copy clears itself once at a safe moment, and keeps saved data', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // pretend the server has a newer build than this page
  // (inside the page: WebKit's page.route can't see requests made under a service worker)
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    window.fetch = (u, o) => String(u).includes('version.json') ? Promise.resolve(new Response(JSON.stringify({ build: '29991231235959' }), { headers: { 'Content-Type': 'application/json' } })) : real(u, o);
  });
  let loads = 0; page.on('load', () => { loads++; });
  await page.evaluate(() => localStorage.setItem('marker', 'kept'));
  await page.reload();
  await expect.poll(() => loads, { timeout: 45000 }).toBeGreaterThanOrEqual(2); // our reload + one refresh
  await page.waitForTimeout(25000);
  expect(loads).toBe(2); // no reload loop
  expect(await page.evaluate(() => localStorage.getItem('marker'))).toBe('kept');
});
