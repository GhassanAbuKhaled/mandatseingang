import { describe, expect, it } from 'vitest';
import { can, policy, ROLES, type Role } from '../src/index.ts';
import type { Action } from '../src/policy.ts';

const sach = ['sachbearbeitung', 'partner'] as const;
const matrix: Record<Action, readonly Role[]> = {
  'anfrage:erstellen': ['mandant'],
  'anfrage:lesen:eigene': ['mandant'],
  'anfrage:lesen:alle': sach,
  'anfrage:oeffnen': sach,
  'triage:lesen': sach,
  'triage:neu_starten': sach,
  'entscheidung:treffen': sach,
  'entscheidung:weiterleiten': ['partner'],
  'training:exportieren': ['partner'],
  'personen:lesen': ['partner'],
};

const rows = ROLES.flatMap((role) =>
  (Object.keys(matrix) as Action[]).map(
    (action) => [role, action, matrix[action].includes(role)] as const,
  ),
);

describe('Mandatseingang policy', () => {
  it('has exactly the 10 actions', () => {
    expect([...policy.actions].sort()).toEqual(Object.keys(matrix).sort());
  });
  it('covers 30 role × action rows', () => expect(rows).toHaveLength(30));
  it.each(rows)('%s / %s → %s', (role, action, expected) => {
    expect(can({ role }, action)).toBe(expected);
  });
});

describe('ROLES', () => {
  it('ist zur Laufzeit unveränderlich', () => {
    expect(Object.isFrozen(ROLES)).toBe(true);
    expect(() => (ROLES as unknown as string[]).push('admin')).toThrow(TypeError);
    expect(ROLES).toEqual(['mandant', 'sachbearbeitung', 'partner']);
  });
});
