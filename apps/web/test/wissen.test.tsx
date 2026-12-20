import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PASSAGEN } from '../src/lib/wissen.ts';
import { renderApp } from './helpers.tsx';

const karten = () => screen.getAllByRole('article');

describe('Wissensbasis (/wissen)', () => {
  it('zeigt alle Passagen der Wissensbasis, ohne Dokumentation wie QUELLEN.md', () => {
    renderApp('/wissen');
    expect(screen.getByRole('heading', { level: 1, name: 'Wissensbasis' })).toBeInTheDocument();
    expect(PASSAGEN.length).toBeGreaterThan(30);
    expect(PASSAGEN.some((p) => /quellen/i.test(p.id))).toBe(false);
    expect(karten()).toHaveLength(PASSAGEN.length);
  });

  it('Filter nach Art: nur Gesetze, jedes mit Link auf den Gesetzestext', async () => {
    renderApp('/wissen');
    const gesetze = PASSAGEN.filter((p) => p.art === 'gesetz');
    await userEvent.click(screen.getByRole('button', { name: `Gesetz (${gesetze.length})` }));
    expect(screen.getByRole('button', { name: `Gesetz (${gesetze.length})` })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(karten()).toHaveLength(gesetze.length);
    for (const karte of karten()) {
      expect(within(karte).getByText('Gesetz')).toBeInTheDocument();
      expect(within(karte).getByRole('link', { name: /Gesetzestext auf/ })).toHaveAttribute(
        'href',
        expect.stringMatching(/^https:\/\/(www\.gesetze-im-internet\.de|eur-lex\.europa\.eu)\//),
      );
    }
    const gwb = screen.getByRole('heading', { name: '§ 134 GWB – Informations- und Wartepflicht' });
    expect(
      within(gwb.closest('article')!).getByRole('link', { name: /Gesetzestext/ }),
    ).toHaveAttribute('href', 'https://www.gesetze-im-internet.de/gwb/__134.html');
  });

  it('Leitfäden und Musterfälle sind als fiktiv gekennzeichnet und haben keinen Gesetzeslink', async () => {
    renderApp('/wissen');
    const leitfaeden = PASSAGEN.filter((p) => p.art === 'leitfaden');
    await userEvent.click(
      screen.getByRole('button', { name: `Leitfaden (fiktiv) (${leitfaeden.length})` }),
    );
    expect(karten()).toHaveLength(leitfaeden.length);
    for (const karte of karten()) {
      expect(within(karte).getByText('Leitfaden (fiktiv)')).toBeInTheDocument();
      expect(within(karte).queryByRole('link')).not.toBeInTheDocument();
    }
    const musterfaelle = PASSAGEN.filter((p) => p.art === 'musterfall');
    await userEvent.click(
      screen.getByRole('button', { name: `Musterfall (fiktiv) (${musterfaelle.length})` }),
    );
    expect(karten()).toHaveLength(musterfaelle.length);
  });

  it('Passagentext ist reiner Text mit Zeilenumbrüchen (pre-line)', () => {
    renderApp('/wissen');
    const gwb = screen.getByRole('heading', { name: '§ 134 GWB – Informations- und Wartepflicht' });
    const text = gwb.closest('article')!.querySelector('[data-passagentext]')!;
    expect(text).toHaveClass('whitespace-pre-line');
    expect(text.textContent).toBe(PASSAGEN.find((p) => p.id === 'gwb-134')!.text);
    expect(text.children).toHaveLength(0);
  });
});
