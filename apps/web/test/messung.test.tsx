import type { Messung } from '@plattform/ai';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import messung from '../../../docs/messung-suche.json';
import { folgenSatz, MESSUNG, offeneVerfahren } from '../src/lib/messung.ts';
import { renderApp } from './helpers.tsx';

const zahl = (n: number) => n.toFixed(2).replace('.', ',');

describe('Messung der Suche (/messung)', () => {
  it('zeigt die Werte aus docs/messung-suche.json', () => {
    renderApp('/messung');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Messung der Suche' }),
    ).toBeInTheDocument();
    const tabelle = screen.getByRole('table', { name: /Ergebnisse/ });
    const zeilen = within(tabelle).getAllByRole('row').slice(1);
    expect(zeilen).toHaveLength(messung.ergebnisse.length);
    messung.ergebnisse.forEach((e, i) => {
      expect(zeilen[i]).toHaveTextContent(zahl(e.hitAt3));
      expect(zeilen[i]).toHaveTextContent(zahl(e.mrr));
    });
    expect(zeilen[0]).toHaveTextContent('Stichwortsuche (BM25)');
    expect(screen.getByText(new RegExp(`${messung.faelle} Testanfragen`))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${messung.passagen} Passagen`))).toBeInTheDocument();
  });

  it('sagt, dass Vektor- und Hybridsuche erst im vollen Setup gemessen werden', () => {
    renderApp('/messung');
    expect(screen.getByText(/Vektor- und Hybridsuche folgen im vollen Setup/)).toBeInTheDocument();
  });

  it('leitet „… folgt / folgen“ aus den gemessenen Verfahren ab', () => {
    const mit = (...methoden: string[]): Messung => ({
      ...MESSUNG,
      ergebnisse: methoden.map((methode) => ({ methode, hitAt3: 0.5, mrr: 0.5 })),
    });
    expect(offeneVerfahren(mit('bm25'))).toEqual(['vektor', 'hybrid']);
    expect(folgenSatz(offeneVerfahren(mit('bm25')))).toBe('Vektor- und Hybridsuche folgen');
    expect(folgenSatz(offeneVerfahren(mit('bm25', 'vektor')))).toBe('Hybridsuche folgt');
    expect(folgenSatz(offeneVerfahren(mit('bm25', 'hybrid')))).toBe('Vektorsuche folgt');
    expect(folgenSatz(offeneVerfahren(mit('bm25', 'vektor', 'hybrid')))).toBeNull();
  });
});
