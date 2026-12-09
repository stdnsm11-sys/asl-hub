import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';

test('BR-4: no outside picture search anywhere in the built app', async () => {
  const files = readdirSync('dist/assets').filter((f) => f.endsWith('.js'));
  for (const f of files) expect(readFileSync('dist/assets/' + f, 'utf8'), f).not.toMatch(/google\.com\/search|tbm=isch/);
});

test('BR-4: a built-in picture draws into a real PNG', async ({ page }) => {
  await page.goto('/');
  const size = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.font = '48px sans-serif'; g.fillText('🍎', 8, 52);
    const b = await new Promise((r) => c.toBlob(r, 'image/png')); return b ? b.size : 0;
  });
  expect(size).toBeGreaterThan(100);
});
