import { test, expect } from '@playwright/test';

// Walks the main screens of the carried-over app on a fresh device, to catch anything
// that broke when the single file became modules.
test('fresh device: add a student, draw a word, visit every tab with no errors', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  // brand-new device gets a first profile automatically
  await page.getByRole('button', { name: 'Dictionary' }).first().click();
  await page.getByRole('button', { name: /Make my first word|New word/ }).first().click();
  await page.locator('#wordInput').fill('cat');
  await page.getByRole('button', { name: /Draw it/ }).click();
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 120, { steps: 8 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /Save to my dictionary/ }).click();
  await page.getByRole('button', { name: 'Dictionary' }).first().click();
  await expect(page.getByRole('button', { name: 'cat' })).toBeVisible();
  for (const tab of ['Phrases', 'Practice', 'Projects', 'Tracking', 'Settings', 'Home']) {
    await page.getByRole('button', { name: new RegExp('^' + tab) }).first().click();
    await expect(page.locator('h1').first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
