import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  generateChecked,
  ProviderError,
  type AiProvider,
  type ProviderAnswer,
  type StructuredRequest,
} from '../src/index.ts';

const schema = z.object({ prioritaet: z.enum(['hoch', 'normal']), grund: z.string() });
const base = { system: 'S', user: 'Fall 1', schemaName: 'triage', schema };
const valid = { prioritaet: 'hoch', grund: 'Frist läuft ab' };

/** Anbieter, der der Reihe nach antwortet (Wert) oder wirft (Error). */
function scripted(...steps: Array<unknown>) {
  const requests: StructuredRequest[] = [];
  const provider: AiProvider = {
    name: 'mock',
    async generate(req): Promise<ProviderAnswer> {
      requests.push(req);
      const step = steps[Math.min(requests.length - 1, steps.length - 1)];
      if (step instanceof Error) throw step;
      return { data: step, model: 'm', source: 'live' };
    },
  };
  return { provider, requests };
}

describe('generateChecked', () => {
  it('gibt eine gültige erste Antwort mit attempts 1 zurück', async () => {
    const { provider, requests } = scripted(valid);
    const result = await generateChecked(provider, base, () => []);
    expect(result).toEqual({ ok: true, value: valid, attempts: 1, model: 'm', source: 'live' });
    expect(requests[0]!.user).toBe('Fall 1');
    expect(requests[0]!.jsonSchema).toMatchObject({
      type: 'object',
      properties: { grund: { type: 'string' } },
    });
  });

  it('reicht recordedAt durch', async () => {
    const provider: AiProvider = {
      name: 'recorded',
      generate: async () => ({
        data: valid,
        model: 'm',
        source: 'aufgezeichnet',
        recordedAt: '2026-12-01T00:00:00.000Z',
      }),
    };
    expect(await generateChecked(provider, base, () => [])).toMatchObject({
      ok: true,
      source: 'aufgezeichnet',
      recordedAt: '2026-12-01T00:00:00.000Z',
    });
  });

  it('fragt nach einer schema-ungültigen Antwort erneut und hängt die Fehler an', async () => {
    const { provider, requests } = scripted({ prioritaet: 'dringend' }, valid);
    const result = await generateChecked(provider, base, () => []);
    expect(result).toMatchObject({ ok: true, attempts: 2, value: valid });
    expect(requests[1]!.user).toMatch(
      /^Fall 1\n\nIhre letzte Antwort war ungültig:\n- prioritaet: .+\n- grund: .+\nAntworten Sie erneut, ausschließlich mit gültigem JSON nach dem Schema\.$/,
    );
  });

  it('meldet die Fehler der fachlichen Prüfung, wenn sie zweimal anschlägt', async () => {
    const { provider, requests } = scripted(valid);
    const result = await generateChecked(provider, base, () => [
      'Frist fehlt',
      'Aktenzeichen unbekannt',
    ]);
    expect(result).toEqual({
      ok: false,
      errors: ['Frist fehlt', 'Aktenzeichen unbekannt'],
      attempts: 2,
      model: 'm',
      source: 'live',
      lastValue: valid,
    });
    expect(requests[1]!.user).toContain(
      '\n- Frist fehlt\n- Aktenzeichen unbekannt\nAntworten Sie erneut',
    );
  });

  it('gibt bei ok:false den letzten Wert zurück, wenn der letzte Versuch nur die fachliche Prüfung verfehlt', async () => {
    const zweiter = { prioritaet: 'normal', grund: 'zweiter Versuch' };
    const { provider } = scripted(valid, zweiter);
    const result = await generateChecked(provider, base, (v) => [`Grund: ${v.grund}`]);
    expect(result).toMatchObject({ ok: false, errors: ['Grund: zweiter Versuch'] });
    expect(result.ok === false && result.lastValue).toEqual(zweiter);
  });

  it('lässt lastValue weg, wenn der letzte Versuch am Schema scheitert', async () => {
    const { provider } = scripted(valid, { prioritaet: 'dringend' });
    const result = await generateChecked(provider, base, () => ['Frist fehlt']);
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty('lastValue');
  });

  it('lässt lastValue weg, wenn der letzte Versuch ein ProviderError ist', async () => {
    const { provider } = scripted(valid, new ProviderError('Netz weg'));
    const result = await generateChecked(provider, base, () => ['Frist fehlt']);
    expect(result).toMatchObject({ ok: false, errors: ['Anbieter nicht erreichbar: Netz weg'] });
    expect(result).not.toHaveProperty('lastValue');
  });

  it('zählt einen ProviderError als Versuch; zwei davon ergeben ok:false', async () => {
    const { provider } = scripted(new ProviderError('Zeitüberschreitung nach 30000 ms'));
    const result = await generateChecked(provider, base, () => []);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.attempts).toBe(2);
    expect(result.errors[0]).toMatch(/^Anbieter nicht erreichbar: Zeitüberschreitung/);
    expect(result.model).toBeUndefined();
  });

  it('erholt sich von einem ProviderError im ersten Versuch', async () => {
    const { provider, requests } = scripted(new ProviderError('Netz weg'), valid);
    expect(await generateChecked(provider, base, () => [])).toMatchObject({
      ok: true,
      attempts: 2,
    });
    expect(requests[1]!.user).toContain('- Anbieter nicht erreichbar: Netz weg');
  });

  it('lässt fremde Fehler durch', async () => {
    const { provider } = scripted(new TypeError('Programmfehler'));
    await expect(generateChecked(provider, base, () => [])).rejects.toThrow('Programmfehler');
  });
});
