import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDatum } from '../src/lib/format.ts';
import type { SessionStore } from '../src/lib/session.ts';
import { FehlerGrenze } from '../src/shell/fehler-grenze.tsx';
import { recordingBackend, renderApp } from './helpers.tsx';
import { createDemoSession } from '../src/lib/demo-session.ts';

const FALLBACK = 'Hier ist etwas schiefgegangen.';

describe('Fehlergrenze', () => {
  // React und der Router melden gefangene Fehler zusätzlich auf der Konsole.
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('zeigt bei einem Fehler in einer Seite einen deutschen Hinweis statt der Router-Meldung', async () => {
    const intakt = createDemoSession(recordingBackend().backend);
    const kaputt: SessionStore = {
      ...intakt,
      getSnapshot: () => {
        throw new Error('kaputt');
      },
    };
    renderApp('/', kaputt);
    expect(await screen.findByRole('heading', { name: FALLBACK })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Startseite' })).toHaveAttribute('href', '#/');
    expect(screen.queryByText(/Unexpected Application Error/)).not.toBeInTheDocument();
  });

  it('fängt auch Fehler außerhalb des Routers', () => {
    function Kaputt(): never {
      throw new Error('kaputt');
    }
    render(
      <FehlerGrenze>
        <Kaputt />
      </FehlerGrenze>,
    );
    expect(screen.getByRole('heading', { name: FALLBACK })).toBeInTheDocument();
  });
});

describe('formatDatum', () => {
  it('formatiert ISO-Zeitpunkte deutsch in Berliner Zeit', () => {
    expect(formatDatum('2026-12-18T09:30:00Z')).toBe('18.12.2026, 10:30');
  });

  it('wirft bei einem ungültigen Datum nicht', () => {
    expect(formatDatum('kein Datum')).toBe('unbekanntes Datum');
  });
});
