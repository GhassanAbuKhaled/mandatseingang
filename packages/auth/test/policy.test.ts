import { describe, expect, it } from 'vitest';
import { can, policy, ROLES, type Role } from '../src/index.ts';
import type { Action } from '../src/policy.ts';

const matrix: Record<Action, readonly Role[]> = {
  'notiz:erstellen': ['mandant', 'sachbearbeitung', 'partner'],
  'notiz:lesen:eigene': ['mandant', 'sachbearbeitung', 'partner'],
  'notiz:lesen:alle': ['sachbearbeitung', 'partner'],
  'notiz:loeschen': ['partner'],
};

const rows = ROLES.flatMap((role) =>
  (Object.keys(matrix) as Action[]).map(
    (action) => [role, action, matrix[action].includes(role)] as const,
  ),
);

describe('template policy', () => {
  it('has exactly the 4 actions', () => {
    expect([...policy.actions].sort()).toEqual(Object.keys(matrix).sort());
  });
  it('covers 12 role × action rows', () => expect(rows).toHaveLength(12));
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
