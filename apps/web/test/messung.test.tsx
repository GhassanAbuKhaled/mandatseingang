import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import messung from '../../../docs/messung-suche.json';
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
});
