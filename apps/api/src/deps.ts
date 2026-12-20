import type { AiProvider, Retriever } from '@plattform/ai';
import type { AuthUser } from '@plattform/auth';

/** Was ein Benutzer im Speicher sehen darf; die Fachspeicher kommen mit den Produkt-Tasks. */
export type Store = Record<string, never>;

export interface AuthProvider {
  authenticate(bearerToken: string): Promise<AuthUser | null>;
}

export type StoreFactory = (user: AuthUser, token: string) => Store;

export interface AppDeps {
  auth: AuthProvider;
  stores: StoreFactory;
  ai?: AiProvider;
  /** Suche über eine Wissensbasis; die Vorlage ruft sie nicht auf, ein Produkt schon. */
  retriever?: Retriever;
  now?: () => Date;
  corsOrigin?: string;
}

/** Hono-Umgebung: was die Middleware an den Request hängt. */
export interface AppEnv {
  Variables: { user: AuthUser; token: string; body: unknown };
}
