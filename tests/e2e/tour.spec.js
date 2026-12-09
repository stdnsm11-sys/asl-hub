import { test, expect } from '@playwright/test';
import { seedV2, snapshot } from '../fixture-v2.js';

const run = (page, fn) => page.evaluate(`(${fn.toString()})(indexedDB)`);

async function walk(page) {
  const card = page.getByRole('dialog', { name: "Tour of what's new" });
  await expect(card).toBeVisible();
  const total = +(await card.locator('.tourcount').textContent()).split(' of ')[1];
  expect(total).toBeGreaterThan(10);
  for (let n = 1; n <= total; n++) {
    // in her real app the grown-up steps ask for her PIN once, like the padlock does
    await expect(card.locator('.tourcount').or(page.locator('input.bigin'))).toBeVisible();
    if (await page.locator('input.bigin').isVisible()) { await page.locator('input.bigin').fill('1234'); await page.getByRole('button', { name: 'Unlock' }).click(); }
    await expect(card.locator('.tourcount')).toHaveText(`${n} of ${total}`);
    await expect(card.locator('.tourwhy')).toBeVisible();
    await card.locator('[data-t="next"]').click();
  }
  await expect(card).toHaveCount(0);
}

test('the tour link opens the real app and walks her own screens without changing anything', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto('/__seed');
  await run(page, seedV2);
  await page.goto('/');
  await expect(page.getByText('Demo Student A')).toBeVisible();
  const before = await run(page, snapshot);
  await page.goto('/?tour=1');
  await expect(page.getByText('The tour only looks')).toBeVisible();
  await walk(page);
  expect(page.url()).not.toContain('tour=1');
  expect(page.url()).not.toContain('sandbox');
  const after = await run(page, snapshot);
  expect(after.counts).toEqual(before.counts);
  expect(after.mediaSums).toEqual(before.mediaSums);
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(names).not.toContain('asl-hub-sandbox');
  expect(errors).toEqual([]);
});

test('Settings "Start the tour" runs in place, and the practice copy still works', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.getByRole('button', { name: /^Settings/ }).click();
  await page.getByRole('button', { name: 'Start the tour' }).click();
  await expect(page.getByRole('dialog', { name: "Tour of what's new" })).toBeVisible();
  expect(page.url()).not.toContain('sandbox');
  await page.locator('.tourcard [data-t="exit"], .tourcard button:has-text("Exit")').first().click();
  await expect(page.locator('.tourcard')).toHaveCount(0);

  await page.goto('/?sandbox=1&tour=1');
  await walk(page);
  await expect(page.getByText('Practice copy · made-up students')).toBeVisible();
  expect(errors).toEqual([]);
});
