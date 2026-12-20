import type { AiProvider, Retriever } from '@plattform/ai';
import type { AuthUser } from '@plattform/auth';
import type { components } from '@plattform/contract';

export type Notiz = components['schemas']['Notiz'];
export type NotizNeu = components['schemas']['NotizNeu'];

export interface NotizStore {
  list(scope: { alle: boolean; besitzerId: string }): Promise<Notiz[]>;
  create(besitzerId: string, input: NotizNeu): Promise<Notiz>;
  remove(id: string): Promise<boolean>;
}

export interface Store {
  notizen: NotizStore;
}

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
