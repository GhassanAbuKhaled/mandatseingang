// README-Bilder: öffnet die gebaute Demo (Vite Preview) mit Playwright und speichert drei PNGs.
// Aufruf: `npm run screenshots` (baut die Demo selbst; Chromium: `npx playwright install chromium`).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = 4174;
const BASIS = `http://127.0.0.1:${PORT}`;
const AUSGABE = 'docs/screenshots';

const bau = spawnSync('npm', ['run', 'build:demo'], { stdio: 'inherit' });
if (bau.status !== 0) process.exit(bau.status ?? 1);

const server = spawn(
  './node_modules/.bin/vite',
  [
    'preview',
    '--config',
    'apps/web/vite.config.ts',
    '--host',
    '127.0.0.1',
    '--port',
    String(PORT),
    '--strictPort',
  ],
  { stdio: 'ignore', detached: true },
);

async function warteAufServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(BASIS)).ok) return;
    } catch {
      // noch nicht bereit
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Der Preview-Server startet nicht.');
}

try {
  await warteAufServer();
  mkdirSync(AUSGABE, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'de-DE',
    });
    const page = await context.newPage();

    // Eingang als Paula (Demo-Start).
    await page.goto(`${BASIS}/`);
    await page.getByRole('table', { name: 'Eingang' }).getByRole('row').nth(7).waitFor();
    // Höheres Fenster, damit Kopf, Demo-Tour, Zähler und alle sieben Zeilen im Bild sind.
    await page.setViewportSize({ width: 1440, height: 1400 });
    await page.screenshot({ path: `${AUSGABE}/eingang.png` });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Detail von A-2026-0142 mit aufgezeichnetem KI-Vorschlag.
    await page
      .getByRole('link', { name: 'Vorabinformation erhalten – Zuschlag an Mitbewerber' })
      .click();
    await page.getByText('Aufgezeichnete KI-Antwort').waitFor();
    await page.getByRole('heading', { name: 'Gefundene Quellen' }).waitFor();
    await page.screenshot({ path: `${AUSGABE}/anfrage.png` });

    // Mandantenportal als Mandantin.
    await page.getByRole('radio', { name: 'Mandantin' }).click();
    await page.getByRole('heading', { name: /^Guten Tag/, level: 1 }).waitFor();
    await page.getByRole('textbox', { name: 'Betreff' }).fill('Kündigung zum 31.01.2027 erhalten');
    await page
      .getByRole('textbox', { name: 'Ihr Anliegen' })
      .fill(
        'Ich habe am 05.01.2027 eine Kündigung erhalten. Bitte prüfen Sie, welche Frist jetzt läuft.',
      );
    await page.screenshot({ path: `${AUSGABE}/mandant.png` });
  } finally {
    await browser.close();
  }
} finally {
  // Eigene Prozessgruppe: beendet auch Kindprozesse, der Port ist danach frei.
  if (server.pid) process.kill(-server.pid);
}
