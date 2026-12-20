import { describe, expect, it } from 'vitest';
import { definePolicy, isRole, type Role } from '../src/index.ts';

const p = definePolicy({ a: ['partner'], b: ['mandant', 'partner'] });

describe('can', () => {
  it('denies null and undefined users', () => {
    expect(p.can(null, 'a')).toBe(false);
    expect(p.can(undefined, 'a')).toBe(false);
  });
  it('denies unknown roles', () => {
    expect(p.can({ role: 'unbekannt' as Role }, 'a')).toBe(false);
  });
  it('denies unknown actions', () => {
    expect(p.can({ role: 'partner' }, 'x' as 'a')).toBe(false);
  });
  it('allows listed roles only', () => {
    expect(p.can({ role: 'partner' }, 'a')).toBe(true);
    expect(p.can({ role: 'mandant' }, 'a')).toBe(false);
  });
});

describe('rolesFor / actions', () => {
  it('returns the matrix entry', () => {
    expect(p.rolesFor('b')).toEqual(['mandant', 'partner']);
  });
  it('lists actions', () => {
    expect(p.actions).toEqual(['a', 'b']);
  });
});

describe('frozen matrix', () => {
  const fixed = definePolicy({ 'notiz:loeschen': ['partner'] });
  it('cannot be changed at runtime', () => {
    const roles = fixed.rolesFor('notiz:loeschen') as Role[];
    expect(() => roles.push('mandant')).toThrow(TypeError);
    expect(() => (fixed.actions as string[]).push('x')).toThrow(TypeError);
    expect(fixed.can({ role: 'mandant' }, 'notiz:loeschen')).toBe(false);
  });
  it('does not treat inherited properties as actions', () => {
    expect(fixed.can({ role: 'partner' }, 'toString' as never)).toBe(false);
  });
  it('returns [] for unknown actions', () => {
    expect(fixed.rolesFor('x' as never)).toEqual([]);
  });
});

describe('isRole', () => {
  it('accepts known roles', () => expect(isRole('partner')).toBe(true));
  it('rejects others', () => {
    expect(isRole('admin')).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
