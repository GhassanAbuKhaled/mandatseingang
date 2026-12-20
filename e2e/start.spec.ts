import { expect, test } from '@playwright/test';

test('Demo: Eingang, Anfrage prüfen und entscheiden, Mandantenportal', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Eingang', level: 1 })).toBeVisible();
  await expect(page.getByText('Musterkanzlei · Prototyp')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Eingang' }).getByRole('row')).toHaveCount(8);

  // Erste Beispielanfrage: geöffnet, KI-Vorschlag mit Zitat und Quellen, dann annehmen.
  await page
    .getByRole('link', { name: 'Vorabinformation erhalten – Zuschlag an Mitbewerber' })
    .click();
  await expect(page.getByRole('heading', { name: 'KI-Vorschlag', level: 2 })).toBeVisible();
  await expect(page.getByText('In Prüfung', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gefundene Quellen' })).toBeVisible();
  await page.getByRole('button', { name: 'Annehmen' }).click();
  await expect(page.getByText('Angenommen', { exact: true }).first()).toBeVisible();

  // Rollenwechsel: Die Mandantin sieht nur ihr Portal.
  await page.getByRole('radio', { name: 'Mandantin' }).click();
  await expect(page.getByRole('heading', { name: /^Guten Tag/, level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).not.toContainText(
    'Eingang',
  );
});
