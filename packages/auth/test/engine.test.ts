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

describe('isRole', () => {
  it('accepts known roles', () => expect(isRole('partner')).toBe(true));
  it('rejects others', () => {
    expect(isRole('admin')).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
