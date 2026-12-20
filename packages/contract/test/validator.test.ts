import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createContractValidator, spec } from '../src/index.ts';

const v = createContractValidator(spec);

describe('operations', () => {
  it('lists exactly the 5 operations', () => {
    expect(v.operations).toEqual([
      { operationId: 'health', method: 'get', path: '/health' },
      { operationId: 'getMe', method: 'get', path: '/me' },
      { operationId: 'listNotizen', method: 'get', path: '/notizen' },
      { operationId: 'createNotiz', method: 'post', path: '/notizen' },
      { operationId: 'deleteNotiz', method: 'delete', path: '/notizen/{id}' },
    ]);
  });
});

describe('validateRequestBody', () => {
  it('accepts a valid body', () => {
    expect(v.validateRequestBody('createNotiz', { titel: 'A', inhalt: '' })).toEqual({ ok: true });
  });
  it('rejects an empty titel', () => {
    expect(v.validateRequestBody('createNotiz', { titel: '', inhalt: '' }).ok).toBe(false);
  });
  it('rejects unknown fields', () => {
    expect(
      v.validateRequestBody('createNotiz', { titel: 'A', inhalt: '', besitzerId: 'x' }).ok,
    ).toBe(false);
  });
  it('reports readable errors', () => {
    const r = v.validateRequestBody('createNotiz', { titel: '', inhalt: '' });
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.errors[0]).toContain('/titel');
  });
  it('rejects a body for an operation without one', () => {
    expect(v.validateRequestBody('listNotizen', {}).ok).toBe(false);
  });
});

describe('validateResponse', () => {
  it('accepts a valid list', () => {
    expect(v.validateResponse('listNotizen', 200, { eintraege: [] })).toEqual({ ok: true });
  });
  it('rejects a wrong shape', () => {
    expect(v.validateResponse('listNotizen', 200, { items: [] }).ok).toBe(false);
  });
  it('accepts a problem response', () => {
    const body = { type: 'about:blank', title: 'Ungültige Anfrage', status: 400 };
    expect(v.validateResponse('createNotiz', 400, body)).toEqual({ ok: true });
  });
  describe('formats', () => {
    const notiz = {
      id: '3f2b8c1e-5d4a-4c8e-9b1a-2e7d6f5a4b3c',
      besitzerId: '7a1c9e2d-0b3f-4a5d-8c6e-1f2a3b4c5d6e',
      titel: 'A',
      inhalt: '',
      erstelltAm: '2026-12-20T10:00:00Z',
    };
    it('accepts valid uuid and date-time', () => {
      expect(v.validateResponse('createNotiz', 201, notiz)).toEqual({ ok: true });
    });
    it('rejects a bad uuid', () => {
      expect(v.validateResponse('createNotiz', 201, { ...notiz, besitzerId: 'x' }).ok).toBe(false);
    });
    it('rejects a bad date-time', () => {
      expect(v.validateResponse('createNotiz', 201, { ...notiz, erstelltAm: 'gestern' }).ok).toBe(
        false,
      );
    });
  });
  it('checks health', () => {
    expect(v.validateResponse('health', 200, { status: 'ok', ki: 'mock' })).toEqual({ ok: true });
    expect(v.validateResponse('health', 200, { status: 'ok' }).ok).toBe(false);
    expect(v.validateResponse('health', 200, { status: 'ok', ki: 'andere' }).ok).toBe(false);
  });
  it('accepts an empty 204', () => {
    expect(v.validateResponse('deleteNotiz', 204, undefined)).toEqual({ ok: true });
  });
  it('rejects a status the contract does not describe', () => {
    expect(v.validateResponse('listNotizen', 418, {})).toEqual({
      ok: false,
      errors: ['Status 418 ist im Vertrag nicht beschrieben'],
    });
  });
});

describe('unknown response reference', () => {
  it('throws instead of treating it as "no content"', () => {
    const broken = createContractValidator({
      paths: {
        '/x': {
          get: { operationId: 'x', responses: { '404': { $ref: '#/components/responses/Fehlt' } } },
        },
      },
      components: { responses: {} },
    });
    expect(() => broken.validateResponse('x', 404, undefined)).toThrow(
      'Unbekannte Antwort-Referenz: #/components/responses/Fehlt',
    );
  });
});

describe('unknown operation', () => {
  it('throws', () => {
    expect(() => v.validateRequestBody('gibtEsNicht', {})).toThrow(
      'Unbekannte Operation: gibtEsNicht',
    );
    expect(() => v.validateResponse('gibtEsNicht', 200, {})).toThrow(
      new Error('Unbekannte Operation: gibtEsNicht'),
    );
  });
});

describe('generated files', () => {
  it('are current', { timeout: 30_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'contract-'));
    try {
      execFileSync(process.execPath, ['scripts/generate.mjs', dir], {
        cwd: join(import.meta.dirname, '..'),
        stdio: 'pipe',
      });
      for (const f of ['schema.d.ts', 'spec.generated.ts']) {
        const committed = readFileSync(join(import.meta.dirname, '../src', f), 'utf8');
        expect(
          readFileSync(join(dir, f), 'utf8'),
          `${f} ist veraltet: npm run contract:generate`,
        ).toBe(committed);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
