import { expect, test } from '@playwright/test';

test('die Demo öffnet die Platzhalter-Startseite', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Mandatseingang – im Aufbau', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('Musterkanzlei · Prototyp')).toBeVisible();
  await expect(page.getByText('API läuft')).toBeVisible();
});
