import type { StructuredRequest } from './providers/types.ts';

/** SHA-256 (hex) über `{ system, user, schemaName }`. Web Crypto, damit der Browser-Demo ihn nutzen kann. */
export async function requestKey(req: StructuredRequest): Promise<string> {
  const text = JSON.stringify({ system: req.system, user: req.user, schemaName: req.schemaName });
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
