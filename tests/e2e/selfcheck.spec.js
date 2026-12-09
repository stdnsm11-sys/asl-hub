import { test, expect } from '@playwright/test';
import { seedV2, snapshot } from '../fixture-v2.js';

test('🩺 Check button runs every device check, touches no student data, and copies a report', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto('/__seed');
  await page.evaluate(`(${seedV2.toString()})(indexedDB)`);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const before = await page.evaluate(`(${snapshot.toString()})(indexedDB)`);
  await page.getByText('Demo Student A').click();
  // students never see the button
  await expect(page.getByRole('button', { name: /Self-check/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.locator('input.bigin').fill('1234');
  await page.locator('input.bigin').press('Enter');
  const btn = page.getByRole('button', { name: /Self-check/ });
  await expect(btn).toBeVisible();
  // top right: its right edge is near the right edge of the bar
  const bb = await btn.boundingBox(); const vw = page.viewportSize().width;
  expect(bb.x + bb.width).toBeGreaterThan(vw - 120);
  await btn.click();
  if (browserName !== 'chromium') await page.locator('#scCam').uncheck(); // no fake camera outside Chromium
  await page.getByRole('button', { name: /Run the check/ }).click();
  await expect(page.locator('#scOut')).toBeVisible({ timeout: 30000 });
  const rows = page.locator('#scList li');
  await expect(rows).toHaveCount(11);
  const statuses = await rows.evaluateAll((ls) => ls.map((l) => l.className + ' ' + l.querySelector('b').textContent));
  expect(statuses.filter((s) => s.startsWith('sc-fail'))).toEqual([]);
  for (const name of ['Works without internet', 'Save and read back a 1 MB test file', 'Grown-up PIN stored safely', 'Easy-to-read fonts loaded', 'Nothing sent off the device']) {
    expect(statuses).toContain('sc-pass ' + name);
  }
  if (browserName === 'chromium') {
    expect(statuses).toContain('sc-pass Camera records small, silent videos');
    await page.getByRole('button', { name: /Copy results for Claude/ }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('ASL Hub self-check');
    expect(text).toMatch(/\d+ passed/);
    expect(text).not.toContain('Demo Student');
  }
  const after = await page.evaluate(`(${snapshot.toString()})(indexedDB)`);
  expect(after.counts).toEqual(before.counts);
  expect(after.mediaSums).toEqual(before.mediaSums);
});
