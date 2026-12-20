import { resolve } from 'node:path';
import { Bm25Retriever, MockProvider, type Retriever } from '@plattform/ai';
import { loadPassages } from '@plattform/ai/node';
import { createContractValidator, spec, type components } from '@plattform/contract';
import { expect } from 'vitest';
import { BEISPIELE } from '../src/domain/beispiele.ts';
import { mockRegeln } from '../src/domain/mock-regeln.ts';
import { DEMO_STICHTAG } from '../src/domain/stichtag.ts';
import {
  createApp,
  createDemoAuth,
  createMemoryStore,
  DEMO_ANMELDUNGEN,
  DEMO_USERS,
  type AppDeps,
  type AuthProvider,
} from '../src/index.ts';
import { record } from './coverage.ts';

export const validator = createContractValidator(spec);

const byName = (name: string) => {
  const user = DEMO_USERS.find((u) => u.name === name);
  if (!user) throw new Error(`Unbekannter Demo-Benutzer: ${name}`);
  return user;
};
export const mara = byName('Mara Mandantin');
export const sven = byName('Sven Sachbearbeiter');
export const paula = byName('Paula Partnerin');

/** Beispiel-Mandant:innen (Absender der Seed-Anfragen); der Demo-Login kennt sie. */
const beispielPerson = (name: string) => {
  const user = DEMO_ANMELDUNGEN.find((u) => u.name === name);
  if (!user) throw new Error(`Unbekannte Beispiel-Person: ${name}`);
  return user;
};
export const erika = beispielPerson('Erika Mustermann');
export const jonas = beispielPerson('Jonas Beispiel');
export const kontaktformular = beispielPerson('Kontaktformular');

export const bearer = (user: { id: string }) => ({ authorization: `Bearer demo:${user.id}` });

export function makeApp(overrides: Partial<AppDeps> = {}) {
  const memory = createMemoryStore();
  const app = createApp({
    auth: createDemoAuth(DEMO_ANMELDUNGEN),
    stores: memory.forUser,
    kiDienst: memory.kiDienst,
    ...overrides,
  });
  return { app, memory };
}

export type TestApp = ReturnType<typeof makeApp>['app'];

const WISSEN = resolve(import.meta.dirname, '../../../wissen');
let wissen: Promise<Retriever> | undefined;

/** BM25 über die echte Wissensbasis `wissen/` (einmal je Testdatei geladen). */
export function wissensSuche(): Promise<Retriever> {
  wissen ??= loadPassages(WISSEN).then((passagen) => new Bm25Retriever(passagen));
  return wissen;
}

/** Einstellbare Uhr für `now` (Zeitstempel). */
export function testUhr(start = '2026-12-20T09:30:00+01:00') {
  let zeit = Date.parse(start);
  return {
    now: () => new Date(zeit),
    stelle(iso: string) {
      zeit = Date.parse(iso);
    },
  };
}

/** Wie die Demo: Testmodus der KI (Regeln, Stichtag), BM25 über `wissen/`, einstellbare Uhr. */
export async function makeTriageApp(overrides: Partial<AppDeps> = {}) {
  const uhr = testUhr();
  const { app, memory } = makeApp({
    ai: new MockProvider(mockRegeln(DEMO_STICHTAG)),
    retriever: await wissensSuche(),
    heute: () => DEMO_STICHTAG,
    now: uhr.now,
    ...overrides,
  });
  return { app, memory, uhr };
}

type Schemas = components['schemas'];
export type AnfrageDetail = Schemas['AnfrageDetail'];
export type AnfrageKurz = Schemas['AnfrageKurz'];
export type Triage = Schemas['Triage'];

/** Body für `createAnfrage` aus einem Beispiel (`BEISPIELE`). */
export function beispiel(schluessel: string): Schemas['AnfrageNeu'] {
  const b = BEISPIELE.find((x) => x.schluessel === schluessel);
  if (!b) throw new Error(`Unbekanntes Beispiel: ${schluessel}`);
  return { betreff: b.betreff, text: b.text, ...(b.unternehmen && { unternehmen: b.unternehmen }) };
}

export const get = (app: TestApp, user: { id: string }, pfad: string) =>
  app.request(`/api${pfad}`, { headers: bearer(user) });

/** POST mit JSON-Body oder (ohne `body`) leer. */
export const post = (app: TestApp, user: { id: string }, pfad: string, body?: unknown) =>
  app.request(
    `/api${pfad}`,
    body === undefined ? { method: 'POST', headers: bearer(user) } : json(user, body),
  );

/** Legt eine Anfrage an (201, vertragsgemäß) und liefert die Antwort. */
export async function anlegen(
  app: TestApp,
  user: { id: string },
  body: Schemas['AnfrageNeu'],
): Promise<AnfrageDetail> {
  const res = await post(app, user, '/anfragen', body);
  expect(res.status, await res.clone().text()).toBe(201);
  return (await expectContract(res, 'createAnfrage')) as AnfrageDetail;
}

/** Detail einer Anfrage (200, vertragsgemäß). */
export async function detail(app: TestApp, user: { id: string }, id: string) {
  const res = await get(app, user, `/anfragen/${id}`);
  expect(res.status).toBe(200);
  return (await expectContract(res, 'getAnfrage')) as AnfrageDetail;
}

/** Liste der Anfragen (200, vertragsgemäß). */
export async function liste(app: TestApp, user: { id: string }, query = '') {
  const res = await get(app, user, `/anfragen${query}`);
  expect(res.status, await res.clone().text()).toBe(200);
  return ((await expectContract(res, 'listAnfragen')) as Schemas['AnfrageListe']).eintraege;
}

/** Ein Anmeldeanbieter, der mit einem internen Fehler ausfällt (wie eine ausgefallene Datenbank). */
export const failingAuth: AuthProvider = {
  authenticate: () => Promise.reject(new Error('geheimer Datenbankfehler mit Stack')),
};

export function json(user: { id: string }, body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { ...bearer(user), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/**
 * Prüft die Antwort gegen den Vertrag, vermerkt die Operation als abgedeckt, liefert den Body.
 * JSON wird geparst; Text-Antworten (z. B. `application/x-ndjson`) prüft der Vertrag als Zeichenkette.
 */
export async function expectContract(res: Response, operationId: string): Promise<unknown> {
  const text = await res.clone().text();
  const typ = res.headers.get('content-type') ?? '';
  const istJson = /^application\/(?:[\w.+-]+\+)?json\b/.test(typ);
  const body: unknown = istJson ? (text === '' ? undefined : JSON.parse(text)) : text;
  if (res.status >= 400) {
    expect(res.headers.get('content-type')).toContain('application/problem+json');
  }
  const result = validator.validateResponse(operationId, res.status, body);
  expect(result, `${operationId} ${res.status}`).toEqual({ ok: true });
  record(operationId);
  return body;
}
