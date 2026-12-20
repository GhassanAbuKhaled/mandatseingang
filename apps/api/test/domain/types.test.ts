import { spec, type components } from '@plattform/contract';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  AKTION_LABEL,
  AKTIONEN,
  DRINGLICHKEIT_LABEL,
  DRINGLICHKEITEN,
  RECHTSGEBIET_LABEL,
  RECHTSGEBIETE,
  STATUS_LABEL,
  STATUS_WERTE,
  type Aktion,
  type Dringlichkeit,
  type Rechtsgebiet,
  type Status,
} from '../../src/domain/types.ts';

type Schemas = components['schemas'];
const vertragsEnum = (name: 'Rechtsgebiet' | 'Dringlichkeit' | 'Status' | 'Aktion') =>
  spec.components.schemas[name].enum;

describe('Domänentypen', () => {
  it('entsprechen genau den Enums des Vertrags (Typprüfung über tsc)', () => {
    expectTypeOf<Rechtsgebiet>().toEqualTypeOf<Schemas['Rechtsgebiet']>();
    expectTypeOf<Dringlichkeit>().toEqualTypeOf<Schemas['Dringlichkeit']>();
    expectTypeOf<Status>().toEqualTypeOf<Schemas['Status']>();
    expectTypeOf<Aktion>().toEqualTypeOf<Schemas['Aktion']>();
    expectTypeOf<(typeof RECHTSGEBIETE)[number]>().toEqualTypeOf<Schemas['Rechtsgebiet']>();
    expectTypeOf<(typeof DRINGLICHKEITEN)[number]>().toEqualTypeOf<Schemas['Dringlichkeit']>();
    expectTypeOf<(typeof STATUS_WERTE)[number]>().toEqualTypeOf<Schemas['Status']>();
    expectTypeOf<(typeof AKTIONEN)[number]>().toEqualTypeOf<Schemas['Aktion']>();
  });

  it('Listen in der Reihenfolge des Vertrags (sie bestimmt auch den Gleichstand im Testmodus)', () => {
    expect(RECHTSGEBIETE).toEqual(vertragsEnum('Rechtsgebiet'));
    expect(DRINGLICHKEITEN).toEqual(vertragsEnum('Dringlichkeit'));
    expect(STATUS_WERTE).toEqual(vertragsEnum('Status'));
    expect(AKTIONEN).toEqual(vertragsEnum('Aktion'));
  });

  it('deutsche Bezeichnungen für jeden Wert', () => {
    expect(Object.values(RECHTSGEBIET_LABEL)).toEqual([
      'Energierecht',
      'Vergaberecht',
      'Arbeitsrecht',
      'Gesellschaftsrecht',
      'Datenschutzrecht',
      'Sonstiges',
    ]);
    expect(DRINGLICHKEIT_LABEL).toEqual({ hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' });
    expect(STATUS_LABEL).toEqual({
      neu: 'Neu',
      in_pruefung: 'In Prüfung',
      angenommen: 'Angenommen',
      abgelehnt: 'Abgelehnt',
      weitergeleitet: 'Weitergeleitet',
    });
    expect(Object.keys(STATUS_LABEL)).toEqual(vertragsEnum('Status'));
    expect(AKTION_LABEL).toEqual({
      annehmen: 'Annehmen',
      korrigieren: 'Korrigieren',
      ablehnen: 'Ablehnen',
      weiterleiten: 'Weiterleiten',
    });
    expect(Object.keys(AKTION_LABEL)).toEqual(vertragsEnum('Aktion'));
  });
});
