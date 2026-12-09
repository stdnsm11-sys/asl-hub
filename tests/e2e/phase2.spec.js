import { test, expect } from '@playwright/test';
import { seedV2, snapshot } from '../fixture-v2.js';

async function seeded(page) {
  await page.route('**/__seed', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto('/__seed');
  await page.evaluate(`(${seedV2.toString()})(indexedDB)`);
  await page.goto('/');
}
const snap = (page) => page.evaluate(`(${snapshot.toString()})(indexedDB)`);
async function unlock(page, pin = '1234') {
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.locator('input.bigin').fill(pin);
  await page.locator('input.bigin').press('Enter');
}
const pinPromptVisible = (page) => page.locator('input.bigin').isVisible();

test.describe('BR-2 Student mode and Grown-up area', () => {
  test('1. students cannot reach any grown-up control without the PIN', async ({ page }) => {
    await seeded(page);
    await expect(page.getByRole('heading', { name: 'Who is signing?' })).toBeVisible();
    await expect(page.getByText('Add a student')).toHaveCount(0);
    await page.getByText('Demo Student A').click();
    for (const name of ['Tracking', 'Settings', 'Review', 'Manage', 'Grown-up review', 'Message as grown-up', 'Add a student']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    // the only way in is the padlock, and it asks for the PIN
    await page.getByRole('button', { name: 'Grown-ups' }).click();
    await expect(page.locator('input.bigin')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('h1.hi')).toBeVisible();
    // wrong PIN keeps it locked
    await unlock(page, '9999');
    await expect(page.getByText("That PIN doesn't match.")).toBeVisible();
  });

  test('2. the old plain-text PIN still works and is stored hashed', async ({ page }) => {
    await seeded(page);
    await expect(page.getByText('Demo Student A')).toBeVisible();
    const s = await snap(page);
    expect(s.kv.settings.pin).toBeUndefined();
    expect(s.kv.settings.pinHash.algo).toBe('SHA-256');
    expect(s.kv.settings.pinHash.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(s.kv)).not.toContain('"1234"');
    await page.getByText('Demo Student A').click();
    await unlock(page);
    await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Manage/ })).toBeVisible();
  });

  test('3. switching students locks the grown-up area again', async ({ page }) => {
    await seeded(page);
    await page.getByText('Demo Student A').click();
    await unlock(page);
    await page.getByRole('button', { name: /^Back to/ }).click();
    // within 10 minutes, the same student re-enters without a PIN... but not after a switch
    await page.getByRole('button', { name: 'Switch student' }).click();
    await page.getByText('Demo Student B').click();
    await page.getByRole('button', { name: 'Grown-ups' }).click();
    expect(await pinPromptVisible(page)).toBe(true);
  });

  test('4. no "he" or "his" anywhere in the screens', async ({ page }) => {
    await seeded(page);
    await page.getByText('Demo Student A').click();
    const texts = [await page.locator('body').innerText()];
    await unlock(page);
    for (const tab of ['Tracking', 'Manage', 'Settings & backups', 'Review']) {
      await page.getByRole('button', { name: new RegExp('^' + tab) }).first().click();
      texts.push(await page.locator('body').innerText());
    }
    await page.getByRole('button', { name: /^Tracking/ }).click();
    await page.getByRole('button', { name: /Reports/ }).click();
    texts.push(await page.locator('body').innerText());
    await page.getByRole('button', { name: /Log a sign/ }).click();
    texts.push(await page.locator('body').innerText());
    for (const t of texts) expect(t).not.toMatch(/\b(he|his|him)\b/i);
    expect(texts.join(' ')).toContain('Why they signed');
  });

  test('5. tap sizes: big Home tiles, padlock at least 44 px', async ({ page }) => {
    await seeded(page);
    for (const b of await page.locator('.whobtn').all()) { const bb = await b.boundingBox(); expect(bb.width).toBeGreaterThanOrEqual(64); expect(bb.height).toBeGreaterThanOrEqual(64); }
    await page.getByText('Demo Student A').click();
    const tiles = page.locator('.bigtile');
    await expect(tiles.first()).toBeVisible();
    expect(await tiles.count()).toBeGreaterThanOrEqual(2);
    expect(await tiles.count()).toBeLessThanOrEqual(4);
    for (const t of await tiles.all()) { const bb = await t.boundingBox(); expect(bb.width).toBeGreaterThanOrEqual(64); expect(bb.height).toBeGreaterThanOrEqual(64); }
    const lock = await page.getByRole('button', { name: 'Grown-ups' }).boundingBox();
    expect(lock.width).toBeGreaterThanOrEqual(44); expect(lock.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('6. turning off My projects and Messages hides the tiles and deletes nothing', async ({ page }) => {
    await seeded(page);
    await page.getByText('Demo Student A').click();
    await expect(page.getByRole('button', { name: 'My projects' })).toBeVisible();
    await unlock(page);
    await page.getByRole('button', { name: /^Manage/ }).click();
    const boxes = page.locator('[data-act="prof-toggle"][data-id="p_demo1"]');
    await boxes.nth(0).click(); await boxes.nth(1).click();
    await page.getByRole('button', { name: /^Back to/ }).click();
    await expect(page.getByRole('button', { name: 'My projects' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Messages' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'My Dictionary' })).toBeVisible();
    const s = await snap(page);
    expect(s.counts.projects).toBe(1);
    expect(s.counts.messages).toBe(1);
  });
});

test.describe('BR-3 smaller, safer video', () => {
  test('7. recording asks for MP4 first at 1.2 Mbps, 30 fps, no sound, and frees the camera', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'uses Chromium fake camera; the real camera is an iPad check');
    await page.addInitScript(() => {
      window.__rec = { gum: [], opts: [], tracks: [] };
      const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => { window.__rec.gum.push(c); const s = await gum(c); window.__rec.tracks.push(...s.getTracks()); return s; };
      const MR = window.MediaRecorder;
      window.MediaRecorder = class extends MR { constructor(s, o) { super(s, o); window.__rec.opts.push(o); } };
      window.MediaRecorder.isTypeSupported = MR.isTypeSupported.bind(MR);
    });
    await seeded(page);
    await page.getByText('Demo Student A').click();
    await page.getByRole('button', { name: 'My Dictionary' }).click();
    await page.getByRole('button', { name: /New word/ }).first().click();
    await page.locator('#wordInput').fill('ball');
    await page.getByRole('button', { name: /Video of me/ }).click();
    await expect(page.locator('#frameGuide')).toBeVisible();
    await expect(page.locator('#shutter')).toBeEnabled();
    await page.locator('#shutter').click();
    await expect(page.locator('#frameGuide')).toBeHidden();
    await expect(page.getByRole('button', { name: /Save to my dictionary/ })).toBeEnabled({ timeout: 15000 });
    const r = await page.evaluate(() => ({ gum: window.__rec.gum, opts: window.__rec.opts, live: window.__rec.tracks.filter((t) => t.readyState === 'live').length }));
    expect(r.gum[0].audio).toBe(false);
    expect(r.gum[0].video.frameRate.ideal).toBe(30);
    expect(r.gum[0].video.width.ideal).toBe(640);
    expect(r.opts[0].videoBitsPerSecond).toBe(1200000);
    const supportsMp4 = await page.evaluate(() => MediaRecorder.isTypeSupported('video/mp4'));
    if (supportsMp4) expect(r.opts[0].mimeType).toMatch(/^video\/mp4/);
    expect(r.live).toBe(0);
  });

  test('8. dictionary grid shows pictures only, no live video players', async ({ page }) => {
    await seeded(page);
    await page.getByText('Demo Student A').click();
    await page.getByRole('button', { name: 'My Dictionary' }).click();
    await expect(page.getByRole('button', { name: 'apple' })).toBeVisible();
    expect(await page.locator('main video').count()).toBe(0);
  });

  test('9. Slow and Loop buttons change the sign video', async ({ page }) => {
    await seeded(page);
    await page.getByText('Demo Student A').click();
    await page.getByRole('button', { name: 'My Dictionary' }).click();
    await page.getByRole('button', { name: 'apple' }).click();
    const vid = page.locator('.vwrap video');
    await expect(vid).toHaveCount(1);
    await page.getByRole('button', { name: /Slow/ }).click();
    await page.getByRole('button', { name: /Loop/ }).click();
    expect(await vid.evaluate((v) => [v.playbackRate, v.loop])).toEqual([0.5, true]);
    await page.getByRole('button', { name: /Slow/ }).click();
    expect(await vid.evaluate((v) => v.playbackRate)).toBe(1);
  });

  test('10. a full iPad shows a calm warning and keeps saved data', async ({ page }) => {
    await seeded(page);
    await page.getByText('Demo Student A').click();
    const before = await snap(page);
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, k) { if (this.name === 'media') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return put.call(this, v, k); };
    });
    await page.getByRole('button', { name: 'My Dictionary' }).click();
    await page.getByRole('button', { name: /New word/ }).first().click();
    await page.locator('#wordInput').fill('cup');
    await page.getByRole('button', { name: /Draw it/ }).click();
    const box = await page.locator('canvas').first().boundingBox();
    await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 120, { steps: 8 }); await page.mouse.up();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: /Save to my dictionary/ }).click();
    await expect(page.getByRole('alertdialog')).toContainText('This iPad is full');
    const after = await snap(page);
    expect(after.counts).toEqual(before.counts);
    expect(after.mediaSums).toEqual(before.mediaSums);
  });
});
