import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { createDemoBackend } from '../src/lib/demo-backend.ts';
import { createDemoSession } from '../src/lib/demo-session.ts';
import { SessionProvider } from '../src/lib/session-provider.tsx';
import { useSession, type SessionStore } from '../src/lib/session.ts';
import { mandant, memoryStorage, partner } from './helpers.tsx';

function renderSession(store: SessionStore) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionProvider store={store}>{children}</SessionProvider>
  );
  return renderHook(() => useSession(), { wrapper });
}

describe('Demo-Sitzung', () => {
  it('startet als Paula Partnerin', () => {
    const { result } = renderSession(createDemoSession(createDemoBackend(memoryStorage())));
    expect(result.current.mode).toBe('demo');
    expect(result.current.me).toMatchObject({
      id: partner.id,
      name: 'Paula Partnerin',
      rolle: 'partner',
    });
    expect(result.current.token).toBe(`demo:${partner.id}`);
  });

  it('switchTo wechselt Benutzer und Rolle', () => {
    const { result } = renderSession(createDemoSession(createDemoBackend(memoryStorage())));
    act(() => result.current.switchTo?.(mandant.id));
    expect(result.current.me?.rolle).toBe('mandant');
    expect(result.current.me?.email).toBe('mara@musterkanzlei.test');
    expect(result.current.token).toBe(`demo:${mandant.id}`);
  });

  it('ignoriert unbekannte Benutzer', () => {
    const { result } = renderSession(createDemoSession(createDemoBackend(memoryStorage())));
    act(() => result.current.switchTo?.('unbekannt'));
    expect(result.current.me?.rolle).toBe('partner');
  });

  it('signOut leert me und Token', () => {
    const { result } = renderSession(createDemoSession(createDemoBackend(memoryStorage())));
    act(() => result.current.signOut());
    expect(result.current.me).toBeNull();
    expect(result.current.token).toBeNull();
  });

  it('hat keine Passwort-Anmeldung', () => {
    const { result } = renderSession(createDemoSession(createDemoBackend(memoryStorage())));
    expect(result.current.signIn).toBeUndefined();
  });
});
