export { createApp } from './app.ts';
export type {
  AppDeps,
  AuthProvider,
  Notiz,
  NotizNeu,
  NotizStore,
  Store,
  StoreFactory,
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
  SEED_NOTIZEN,
  type MemoryState,
  type MemoryStoreOptions,
  type Persistence,
} from './store/memory.ts';
