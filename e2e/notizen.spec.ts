import { expect, test, type Page } from '@playwright/test';

const SEED = ['Ideen für den ersten Kundentermin sammeln', 'Rückfrage zur Rechnung klären'];
const NOTIZ = 'E2E-Notiz';

/** „Mara“ = Demo-Mandant, „Paula“ = Demo-Partner (siehe Rollenschalter im Kopf). */
const alsMara = (page: Page) => page.getByRole('radio', { name: 'Mandant' }).click();
const alsPaula = (page: Page) => page.getByRole('radio', { name: 'Partner' }).click();

const zeile = (page: Page, titel: string) =>
  page.getByRole('table', { name: 'Notizen' }).getByRole('row', { name: new RegExp(titel) });

test('Notiz anlegen, als Partner sehen und löschen, Zustand überlebt Neuladen, Zurücksetzen stellt den Seed her', async ({
  page,
}) => {
  await page.goto('/#/notizen');
  await expect(page.getByRole('heading', { name: 'Notizen', level: 1 })).toBeVisible();

  // Mara legt eine Notiz an.
  await alsMara(page);
  await expect(page.getByRole('heading', { name: 'Ihre Notizen' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Titel' }).fill(NOTIZ);
  await page.getByRole('textbox', { name: /Inhalt/ }).fill('Von Mara im Ende-zu-Ende-Test.');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(zeile(page, NOTIZ)).toBeVisible();

  // Paula sieht sie (und die Seed-Notizen) und darf löschen.
  await alsPaula(page);
  await expect(page.getByRole('heading', { name: 'Alle Notizen' })).toBeVisible();
  await expect(zeile(page, NOTIZ)).toBeVisible();
  for (const titel of SEED) await expect(zeile(page, titel)).toBeVisible();

  // Der Zustand bleibt nach dem Neuladen erhalten (Speicher im Browser).
  await page.reload();
  await expect(zeile(page, NOTIZ)).toBeVisible();

  await page.getByRole('button', { name: `Notiz „${NOTIZ}“ löschen` }).click();
  await expect(zeile(page, NOTIZ)).toHaveCount(0);
  await page.reload();
  await expect(zeile(page, NOTIZ)).toHaveCount(0);

  // „Demo zurücksetzen“ stellt den Seed wieder her: erst eine Seed-Notiz löschen, dann zurücksetzen.
  await page.getByRole('button', { name: `Notiz „${SEED[0]}“ löschen` }).click();
  await expect(zeile(page, SEED[0]!)).toHaveCount(0);
  await page.getByRole('button', { name: 'Demo zurücksetzen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Demo zurückgesetzt.' })).toBeVisible();
  for (const titel of SEED) await expect(zeile(page, titel)).toBeVisible();
  await expect(page.getByRole('table', { name: 'Notizen' }).getByRole('row')).toHaveCount(
    SEED.length + 1, // + Kopfzeile
  );
});
