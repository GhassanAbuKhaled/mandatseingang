import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const BETREFF_NEU = 'Kündigung meines Arbeitsvertrags';
const TEXT_NEU =
  'Ich habe am 10.01.2027 die Kündigung meines Arbeitsvertrags erhalten. Die Frist zur Klage läuft bis zum 20.01.2027, bitte um Rückmeldung.';
const BETREFF_0142 = 'Vorabinformation erhalten – Zuschlag an Mitbewerber';
const HERKUNFT_0142 = 'Aufgezeichnete KI-Antwort · Claude · 20.12.2026';
const SEED_NUMMERN = [
  'A-2026-0136',
  'A-2026-0137',
  'A-2026-0138',
  'A-2026-0139',
  'A-2026-0140',
  'A-2026-0141',
  'A-2026-0142',
];

type Rolle = 'Mandantin' | 'Sachbearbeitung' | 'Partnerin';

async function alsRolle(page: Page, rolle: Rolle) {
  await page.getByRole('radio', { name: rolle }).click();
  await expect(page.getByRole('radio', { name: rolle })).toBeChecked();
}

const eingang = (page: Page) => page.getByRole('table', { name: 'Eingang' });
const zeileMit = (page: Page, betreff: string) =>
  eingang(page).getByRole('row').filter({ hasText: betreff });

// Jeder Test läuft in einem frischen Browser-Kontext (leerer localStorage) und startet so mit der
// unberührten Demo als Paula.
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Eingang', level: 1 })).toBeVisible();
  await expect(eingang(page).getByRole('row')).toHaveCount(8);
});

test('Mara stellt eine Anfrage, Sven korrigiert sie', async ({ page }) => {
  await alsRolle(page, 'Mandantin');
  await expect(page.getByRole('heading', { name: /^Guten Tag/, level: 1 })).toBeVisible();
  await page.getByRole('textbox', { name: 'Betreff' }).fill(BETREFF_NEU);
  await page.getByRole('textbox', { name: 'Ihr Anliegen' }).fill(TEXT_NEU);
  await page.getByRole('button', { name: 'Anfrage senden' }).click();
  await expect(
    page.getByText('Vielen Dank. Ihre Anfrage ist eingegangen und wird geprüft.'),
  ).toBeVisible();

  const eintrag = page
    .getByRole('region', { name: 'Meine Anfragen' })
    .getByRole('listitem')
    .filter({ hasText: BETREFF_NEU });
  await expect(eintrag).toBeVisible();
  await expect(eintrag).toContainText('Neu');
  // Die Mandantin sieht keine KI-Einschätzung.
  await expect(eintrag).not.toContainText('Arbeitsrecht');
  await expect(eintrag).not.toContainText('Testmodus');

  await alsRolle(page, 'Sachbearbeitung');
  await expect(eingang(page)).toBeVisible();
  await expect(zeileMit(page, BETREFF_NEU)).toContainText('Neu');
  await zeileMit(page, BETREFF_NEU).getByRole('link', { name: BETREFF_NEU }).click();

  // Neuer Freitext: keine Aufzeichnung, also der regelbasierte Testmodus mit mindestens einer Quelle.
  await expect(page.getByText('Testmodus (regelbasiert)')).toBeVisible();
  const quellen = page.getByRole('region', { name: 'Gefundene Quellen' });
  await expect(quellen.getByRole('article').first()).toBeVisible();
  // Das Datum aus dem Text wird als Frist erkannt.
  await expect(page.getByRole('list', { name: 'Fristen' })).toContainText('20.01.2027');
  expect(await quellen.getByRole('article').count()).toBeGreaterThanOrEqual(1);

  await page.getByRole('button', { name: 'Korrigieren' }).click();
  // Der Testmodus schlägt Arbeitsrecht/Mittel vor: Arbeitsrecht bleibt, die Dringlichkeit wird auf Hoch korrigiert.
  await page.getByLabel('Rechtsgebiet').selectOption({ label: 'Arbeitsrecht' });
  await page.getByLabel('Dringlichkeit').selectOption({ label: 'Hoch' });
  await page.getByRole('button', { name: 'Korrigiert annehmen' }).click();
  await expect(page.getByText('Korrigiert und angenommen', { exact: true })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Eingang' })
    .click();
  await expect(zeileMit(page, BETREFF_NEU)).toContainText('Angenommen');
  await expect(zeileMit(page, BETREFF_NEU)).toContainText('Arbeitsrecht');
});

test('Paula leitet die aufgezeichnete Anfrage weiter und exportiert Trainingsdaten', async ({
  page,
}) => {
  await page.getByRole('link', { name: BETREFF_0142 }).click();
  await expect(page).toHaveURL(/#\/anfrage\/.+/);
  await expect(page.getByText(HERKUNFT_0142)).toBeVisible();
  const pruefungen = page.getByRole('list', { name: 'Prüfungen der KI-Antwort' });
  await expect(pruefungen.getByRole('listitem')).toHaveCount(3);
  await expect(pruefungen).toContainText('Antwortformat gültig');

  // Neu laden auf der Detailseite: Seite und Inhalt bleiben.
  const url = page.url();
  await page.reload();
  await expect(page).toHaveURL(url);
  await expect(page.getByText(HERKUNFT_0142)).toBeVisible();

  const entscheidung = page.getByRole('region', { name: 'Entscheidung' });
  await entscheidung.getByRole('button', { name: 'Weiterleiten' }).click();
  await page.getByLabel('Weiterleiten an').selectOption({ label: 'Sven Sachbearbeiter' });
  await entscheidung.getByRole('button', { name: 'Weiterleiten' }).click();
  await expect(
    page.getByText('Weitergeleitet an Sven Sachbearbeiter', { exact: true }),
  ).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Eingang' })
    .click();
  await expect(zeileMit(page, BETREFF_0142)).toContainText('Weitergeleitet');

  const erwartet = page.waitForEvent('download');
  await page.getByRole('button', { name: /Trainingsdaten exportieren/ }).click();
  const datei = await erwartet;
  const zeilen = (await readFile(await datei.path(), 'utf8')).split('\n').filter((z) => z.trim());
  expect(zeilen.length).toBeGreaterThanOrEqual(1);
  for (const z of zeilen) {
    const json = JSON.parse(z) as Record<string, unknown>;
    expect(json).toHaveProperty('messages');
    expect(json).toHaveProperty('meta');
  }
});

test('Demo zurücksetzen stellt genau die sieben Beispiele wieder her', async ({ page }) => {
  // Zustand ändern: eine Anfrage ablehnen und eine neue stellen.
  await page.getByRole('link', { name: BETREFF_0142 }).click();
  const entscheidung = page.getByRole('region', { name: 'Entscheidung' });
  await entscheidung.getByRole('button', { name: 'Ablehnen' }).click();
  await page.getByLabel('Begründung (Pflicht)').fill('Kein Mandat in diesem Bereich');
  await entscheidung.getByRole('button', { name: 'Ablehnen' }).click();
  await expect(page.getByText('Abgelehnt', { exact: true }).first()).toBeVisible();
  await alsRolle(page, 'Mandantin');
  await page.getByRole('textbox', { name: 'Betreff' }).fill(BETREFF_NEU);
  await page.getByRole('textbox', { name: 'Ihr Anliegen' }).fill(TEXT_NEU);
  await page.getByRole('button', { name: 'Anfrage senden' }).click();
  await expect(page.getByText('Vielen Dank. Ihre Anfrage ist eingegangen')).toBeVisible();
  await alsRolle(page, 'Partnerin');
  await expect(eingang(page).getByRole('row')).toHaveCount(9);

  await page.getByRole('button', { name: 'Demo zurücksetzen' }).click();
  await expect(eingang(page).getByRole('row')).toHaveCount(8);
  await expect(zeileMit(page, BETREFF_NEU)).toHaveCount(0);
  await expect(zeileMit(page, BETREFF_0142)).not.toContainText('Abgelehnt');

  // Die Nummern stehen nur auf den Detailseiten: alle sieben Links öffnen und sammeln.
  const hrefs = await eingang(page)
    .getByRole('link')
    .evaluateAll((l) => l.map((a) => a.getAttribute('href') ?? ''));
  expect(hrefs).toHaveLength(7);
  const nummern: string[] = [];
  for (const href of hrefs) {
    await page.goto(`/${href}`);
    const nummer = page.getByRole('main').getByText(/^A-2026-\d{4}$/);
    await expect(nummer).toBeVisible();
    nummern.push((await nummer.textContent()) ?? '');
  }
  expect(nummern.sort()).toEqual(SEED_NUMMERN);
});
