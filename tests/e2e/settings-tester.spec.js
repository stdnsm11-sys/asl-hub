import { test, expect } from '@playwright/test';

test('Settings has an Open the tester button that opens the Dev Kit', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Grown-ups' }).click();
  await page.getByRole('button', { name: /^Settings/ }).click();
  await page.getByRole('button', { name: 'Open the tester' }).click();
  await expect(page.getByRole('dialog', { name: 'Dev Kit tester' })).toBeVisible();
});
