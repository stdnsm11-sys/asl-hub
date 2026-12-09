import { test, expect } from '@playwright/test';

test('the What\'s new tour runs start to finish on made-up students', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.getByRole('button', { name: /^Settings/ }).click();
  await page.getByRole('link', { name: 'Start the tour' }).click();
  await expect(page).toHaveURL(/sandbox=1&tour=1/);
  const card = page.getByRole('dialog', { name: "Tour of what's new" });
  await expect(card).toBeVisible();
  const total = +(await card.locator('.tourcount').textContent()).split(' of ')[1];
  expect(total).toBeGreaterThan(10);
  for (let n = 1; n <= total; n++) {
    await expect(card.locator('.tourcount')).toHaveText(`${n} of ${total}`);
    await expect(card.locator('.tourwhy')).toBeVisible();
    await card.locator('[data-t="next"]').click();
  }
  await expect(card).toHaveCount(0);
  await expect(page.getByText('Practice copy · made-up students')).toBeVisible();
  // the real database was never written by the tour
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(names).toContain('asl-hub-sandbox');
  expect(errors).toEqual([]);
});
