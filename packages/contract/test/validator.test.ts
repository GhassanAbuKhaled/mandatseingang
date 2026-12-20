import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createContractValidator, spec } from '../src/index.ts';

const v = createContractValidator(spec);

describe('operations', () => {
  it('lists exactly the 2 operations', () => {
    expect(v.operations).toEqual([
      { operationId: 'health', method: 'get', path: '/health' },
      { operationId: 'getMe', method: 'get', path: '/me' },
    ]);
  });
});

// Anfrage-Validierung, Formate und 204: an einem eigenen Mini-Vertrag, weil der echte Vertrag
// derzeit nur zwei lesende Operationen hat.
const mini = createContractValidator({
  paths: {
    '/items': {
      post: {
        operationId: 'createItem',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                required: ['titel'],
                properties: { titel: { type: 'string', minLength: 1 } },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'ok',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['id', 'am'],
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    am: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          '204': { description: 'leer' },
        },
      },
    },
    '/leer': { get: { operationId: 'leer', responses: { '200': { description: 'ok' } } } },
  },
  components: {},
});

describe('validateRequestBody', () => {
  it('accepts a valid body', () => {
    expect(mini.validateRequestBody('createItem', { titel: 'A' })).toEqual({ ok: true });
  });
  it('rejects an empty titel', () => {
    expect(mini.validateRequestBody('createItem', { titel: '' }).ok).toBe(false);
  });
  it('rejects unknown fields', () => {
    expect(mini.validateRequestBody('createItem', { titel: 'A', x: 1 }).ok).toBe(false);
  });
  it('reports readable errors', () => {
    const r = mini.validateRequestBody('createItem', { titel: '' });
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.errors[0]).toContain('/titel');
  });
  it('rejects a body for an operation without one', () => {
    expect(mini.validateRequestBody('leer', {}).ok).toBe(false);
  });
});

describe('validateResponse', () => {
  it('rejects a wrong shape', () => {
    expect(v.validateResponse('getMe', 200, { items: [] }).ok).toBe(false);
  });
  it('accepts a problem response', () => {
    const body = { type: 'about:blank', title: 'Nicht angemeldet', status: 401 };
    expect(v.validateResponse('getMe', 401, body)).toEqual({ ok: true });
  });
  describe('formats', () => {
    const item = { id: '3f2b8c1e-5d4a-4c8e-9b1a-2e7d6f5a4b3c', am: '2026-12-20T10:00:00Z' };
    it('accepts valid uuid and date-time', () => {
      expect(mini.validateResponse('createItem', 201, item)).toEqual({ ok: true });
    });
    it('rejects a bad uuid', () => {
      expect(mini.validateResponse('createItem', 201, { ...item, id: 'x' }).ok).toBe(false);
    });
    it('rejects a bad date-time', () => {
      expect(mini.validateResponse('createItem', 201, { ...item, am: 'gestern' }).ok).toBe(false);
    });
  });
  it('checks health', () => {
    expect(v.validateResponse('health', 200, { status: 'ok', ki: 'mock' })).toEqual({ ok: true });
    expect(v.validateResponse('health', 200, { status: 'ok' }).ok).toBe(false);
    expect(v.validateResponse('health', 200, { status: 'ok', ki: 'andere' }).ok).toBe(false);
  });
  it('accepts an empty 204', () => {
    expect(mini.validateResponse('createItem', 204, undefined)).toEqual({ ok: true });
  });
  it('rejects a status the contract does not describe', () => {
    expect(v.validateResponse('getMe', 418, {})).toEqual({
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
