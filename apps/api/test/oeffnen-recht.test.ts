import type * as Auth from '@plattform/auth';
import { describe, expect, it, vi } from 'vitest';
import {
  anlegen,
  beispiel,
  detail,
  expectContract,
  makeTriageApp,
  mara,
  post,
  sven,
} from './helpers.ts';

// Öffnen hängt an `anfrage:oeffnen`, nicht an `anfrage:lesen:alle`. Beide Aktionen haben heute
// dieselben Rollen, ein Test über die Rollen allein sähe einen Rückfall nicht. Deshalb entzieht
// diese Datei allen nur `anfrage:oeffnen`: Lesen muss weiter gehen, Öffnen nicht.
vi.mock('@plattform/auth', async (importOriginal) => {
  const echt = await importOriginal<typeof Auth>();
  return {
    ...echt,
    can: (...args: Parameters<typeof echt.can>) =>
      args[1] !== 'anfrage:oeffnen' && echt.can(...args),
  };
});

describe('openAnfrage hängt an anfrage:oeffnen', () => {
  it('ohne anfrage:oeffnen: 403, Lesen geht weiter, der Status bleibt neu', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const res = await post(app, sven, `/anfragen/${a.id}/oeffnen`);
    expect(res.status).toBe(403);
    await expectContract(res, 'openAnfrage');
    expect((await detail(app, sven, a.id)).status).toBe('neu');
  });
});
