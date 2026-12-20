import { expect } from 'vitest';
import { createContractValidator, spec } from '@plattform/contract';
import {
  createApp,
  createDemoAuth,
  createMemoryStore,
  DEMO_USERS,
  type AppDeps,
  type StoreFactory,
} from '../src/index.ts';
import { record } from './coverage.ts';

export const validator = createContractValidator(spec);

const byName = (name: string) => {
  const user = DEMO_USERS.find((u) => u.name === name);
  if (!user) throw new Error(`Unbekannter Demo-Benutzer: ${name}`);
  return user;
};
export const mara = byName('Demo-Mandant');
export const sven = byName('Demo-Sachbearbeitung');
export const paula = byName('Demo-Partner');

export const bearer = (user: { id: string }) => ({ authorization: `Bearer demo:${user.id}` });

export function makeApp(overrides: Partial<AppDeps> = {}) {
  const memory = createMemoryStore({ seed: { version: 1, notizen: [] } });
  const app = createApp({
    auth: createDemoAuth(DEMO_USERS),
    stores: memory.forUser,
    ...overrides,
  });
  return { app, memory };
}

export const failingStores: StoreFactory = () => {
  const boom = () => Promise.reject(new Error('geheimer Datenbankfehler mit Stack'));
  return { notizen: { list: boom, create: boom, remove: boom } };
};

export function json(user: { id: string }, body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { ...bearer(user), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/** Prüft die Antwort gegen den Vertrag, vermerkt die Operation als abgedeckt, liefert den Body. */
export async function expectContract(res: Response, operationId: string): Promise<unknown> {
  const text = await res.clone().text();
  const body: unknown = text === '' ? undefined : JSON.parse(text);
  if (res.status >= 400) {
    expect(res.headers.get('content-type')).toContain('application/problem+json');
  }
  const result = validator.validateResponse(operationId, res.status, body);
  expect(result, `${operationId} ${res.status}`).toEqual({ ok: true });
  record(operationId);
  return body;
}
