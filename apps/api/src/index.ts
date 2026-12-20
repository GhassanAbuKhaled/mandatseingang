export { createApp } from './app.ts';
export {
  KonfliktError,
  type AnfrageFilter,
  type AppDeps,
  type AuthProvider,
  type Store,
  type KiDienst,
  type KiDienstFactory,
  type StoreContext,
  type StoreFactory,
} from './deps.ts';
export { problem } from './problem.ts';
export { requireUser, allow } from './middleware/auth.ts';
export { validBody } from './middleware/validate.ts';
export { createDemoAuth } from './auth/demo.ts';
export { DEMO_USERS } from './auth/demo-users.ts';
// Die Supabase-Adapter (auth/supabase.ts, store/supabase.ts) stehen bewusst nicht hier: Der
// Browser-Demo importiert diesen Einstieg und soll supabase-js nicht mitladen.
export {
  createMemoryStore,
  DEFAULT_SEED,
  type MemoryState,
  type MemoryStoreOptions,
  type Persistence,
} from './store/memory.ts';
// Domäne, die auch die Browser-Demo braucht (Seed, Testmodus, Stichtag, Aufzeichnungen).
export { AUFNAHMEN } from './domain/aufnahmen.ts';
export { BEISPIEL_MANDANTEN, BEISPIELE } from './domain/beispiele.ts';
export { mockRegeln } from './domain/mock-regeln.ts';
export { DEMO_ANMELDUNGEN, DEMO_PERSONEN } from './domain/personen.ts';
export {
  seedBeispiele,
  SEED_AKTIONEN,
  type SeedAnfrage,
  type SeedUmgebung,
} from './domain/seed.ts';
export { DEMO_STICHTAG } from './domain/stichtag.ts';
export type {
  AnfrageRow,
  EntscheidungRow,
  PersonRow,
  TriageRow,
  VerlaufRow,
} from './domain/types.ts';
