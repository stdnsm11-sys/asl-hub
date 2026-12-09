import { test, expect } from '@playwright/test';
import { seedV2, snapshot } from '../fixture-v2.js';

async function openKit(page) {
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto('/__seed');
  await page.evaluate(`(${seedV2.toString()})(indexedDB)`); // the "real" data, which must not change
  await page.goto('/');
  const before = await page.evaluate(`(${snapshot.toString()})(indexedDB)`);
  // fixed in the top right on every screen, even before a student is picked
  const btn = page.getByRole('button', { name: 'Dev Kit tester' });
  await expect(btn).toBeVisible();
  const bb = await btn.boundingBox();
  expect(bb.x + bb.width).toBeGreaterThan(page.viewportSize().width - 70);
  expect(bb.y).toBeLessThan(70);
  await btn.click();
  await page.locator('input.bigin').fill('1234');
  await page.locator('input.bigin').press('Enter');
  await expect(page.getByRole('dialog', { name: 'Dev Kit tester' })).toBeVisible();
  return before;
}

test('Dev Kit: one feature runs on its own', async ({ page }) => {
  await openKit(page);
  await page.locator('.dk-suite[data-id="lock"] [data-dk="one"]').click();
  await expect(page.locator('.dk-suite[data-id="lock"]')).toHaveClass(/dk-(pass|fail|warn)/, { timeout: 30000 });
  const text = await page.locator('.dk-suite[data-id="lock"]').innerText();
  expect(await page.locator('.dk-suite[data-id="lock"]').getAttribute('class'), text).toContain('dk-pass');
  await expect(page.locator('.dk-suite[data-id="student"]')).not.toHaveClass(/dk-(pass|fail)/);
});

test('Dev Kit: Run all passes every feature and leaves real data alone', async ({ page, context, browserName }) => {
  test.setTimeout(180000);
  if (browserName === 'chromium') await context.grantPermissions(['camera', 'clipboard-read', 'clipboard-write']);
  const posts = [];
  await page.route('**/', (r) => { if (r.request().method() === 'POST') { posts.push(r.request().postData()); return r.fulfill({ status: 200, body: 'ok' }); } return r.fallback(); });
  const before = await openKit(page);
  await page.getByRole('button', { name: 'Run all' }).click();
  await expect(page.getByRole('button', { name: 'Run all' })).toBeEnabled({ timeout: 170000 });
  const rows = await page.locator('.dk-suite').evaluateAll((ls) => ls.map((l) => [l.dataset.id, l.className, l.innerText.replace(/\s+/g, ' ').slice(0, 400)]));
  const failed = rows.filter(([id, cls]) => !/dk-(pass|warn)/.test(cls) && !(id === 'video' && browserName !== 'chromium'));
  expect(failed, JSON.stringify(failed, null, 1)).toEqual([]);
  if (browserName === 'chromium') {
    await page.getByRole('button', { name: 'Copy report' }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('ASL Hub Dev Kit report');
    expect(text).toContain('[PASS] Grown-up lock and PIN');
  }
  // the report sends itself to the site's Netlify form, with no student data
  await expect(page.locator('#dkSend')).toHaveText('Sent to Claude ✓');
  expect(posts.length).toBe(1);
  const form = new URLSearchParams(posts[0]);
  expect(form.get('form-name')).toBe('devkit-report');
  expect(form.get('report')).toContain('ASL Hub Dev Kit report');
  expect(form.get('summary')).toMatch(/passed/);
  const after = await page.evaluate(`(${snapshot.toString()})(indexedDB)`);
  expect(after.counts).toEqual(before.counts);
  expect(after.mediaSums).toEqual(before.mediaSums);
  // the sandbox database is cleaned up
  expect(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).not.toContain('asl-hub-sandbox');
});
