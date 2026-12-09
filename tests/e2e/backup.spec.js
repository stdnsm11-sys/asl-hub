import { test, expect } from '@playwright/test';
import { seedV2 } from '../fixture-v2.js';
import { readFileSync } from 'node:fs';

test('Back up saves a real .zip that any computer can open', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'downloads are checked in Chromium');
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto('/__seed');
  await page.evaluate(`(${seedV2.toString()})(indexedDB)`);
  await page.goto('/');
  await page.getByText('Demo Student A').click();
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.locator('input.bigin').fill('1234'); await page.locator('input.bigin').press('Enter');
  await page.getByRole('button', { name: /^Settings/ }).click();
  await page.getByRole('button', { name: /^Back up$/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Save or share/ }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^asl-hub-backup-\d{4}-\d{2}-\d{2}\.zip$/);
  const path = await dl.path();
  const buf = readFileSync(path);
  expect(buf.subarray(0, 2).toString()).toBe('PK');
  await expect(page.getByText(/Last backup today/)).toBeVisible();
});
