import { spec } from '@plattform/contract';
import { describe, expect, it } from 'vitest';
import { makeApp, validator } from './helpers.ts';

/** Basis-Pfad des Vertrags (`servers[0].url`, hier `/api`). */
const BASIS: string = spec.servers[0].url;

/**
 * Routen der Hono-App als „METHODE /pfad“, Pfadparameter wie im Vertrag (`:id` → `{id}`).
 * `ALL`-Einträge sind Middleware (CORS, Body-Limit, Anmeldung); Middleware an einer Route
 * (z. B. `allow(…)`) erscheint als weiterer Eintrag mit gleicher Methode und gleichem Pfad.
 */
function appRouten(routes: readonly { method: string; path: string }[]): string[] {
  const routen = routes
    .filter((r) => r.method !== 'ALL')
    .map((r) => `${r.method} ${r.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}')}`);
  return [...new Set(routen)].sort();
}

const vertragsRouten = validator.operations
  .map((o) => `${o.method.toUpperCase()} ${BASIS}${o.path}`)
  .sort();

describe('Routen und Vertrag', () => {
  const routen = appRouten(makeApp().app.routes);

  it('liest Routen aus der App und Operationen aus dem Vertrag', () => {
    expect(BASIS).toBe('/api');
    expect(routen.length).toBeGreaterThan(0);
    expect(vertragsRouten.length).toBeGreaterThan(0);
  });

  it('jede Route der App steht im Vertrag', () => {
    expect(
      routen.filter((r) => !vertragsRouten.includes(r)),
      'Route ohne Eintrag in packages/contract/openapi.yaml: zuerst den Vertrag ergänzen',
    ).toEqual([]);
  });

  // bis Task 17: die Routen der Anfragen, Triage, Entscheidungen und des Exports kommen erst dort.
  // Task 17 stellt den Test wieder her (it.todo → it).
  it.todo('jede Operation des Vertrags hat eine Route in der App');

  it('wandelt Pfadparameter um und ignoriert Middleware', () => {
    expect(
      appRouten([
        { method: 'ALL', path: '/api/*' },
        { method: 'DELETE', path: '/api/gegenstand/:id' },
        { method: 'DELETE', path: '/api/gegenstand/:id' },
      ]),
    ).toEqual(['DELETE /api/gegenstand/{id}']);
  });
});
