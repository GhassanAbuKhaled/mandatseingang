import { Hono } from 'hono';
import type { AppDeps, AppEnv } from '../deps.ts';
import { kalendertag } from '../domain/stichtag.ts';
import { istTrainingsbeispiel, toTrainingLine } from '../domain/training.ts';
import { allow } from '../middleware/auth.ts';

/** Trainingsdaten als JSON Lines: eine Zeile je Entscheidung, die eine Einordnung festlegt. */
export function trainingRoutes(deps: AppDeps) {
  const now = deps.now ?? (() => new Date());
  return new Hono<AppEnv>().get('/training/export', allow('training:exportieren'), async (c) => {
    const store = c.var.store;
    const zeilen: string[] = [];
    for (const e of await store.entscheidungen.listAll()) {
      const [anfrage, triage] = await Promise.all([
        store.anfragen.get(e.anfrageId),
        store.triagen.current(e.anfrageId),
      ]);
      if (anfrage && istTrainingsbeispiel(triage, e))
        zeilen.push(toTrainingLine(anfrage, triage, e));
    }
    return c.body(zeilen.map((z) => `${z}\n`).join(''), 200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'content-disposition': `attachment; filename="trainingsdaten-${kalendertag(now())}.jsonl"`,
    });
  });
}
