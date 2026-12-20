import type { AiProvider, Retriever } from '@plattform/ai';
import type { AuthUser } from '@plattform/auth';
import type { AnfrageEingabe } from './domain/prompt.ts';
import { BEREITS_ENTSCHIEDEN } from './domain/regeln.ts';
import type { TriageErgebnis } from './domain/triage.ts';
import type {
  AnfrageRow,
  Dringlichkeit,
  EntscheidungRow,
  PersonRow,
  Rechtsgebiet,
  Status,
  TriageRow,
  VerlaufRow,
} from './domain/types.ts';

export interface AnfrageFilter {
  /** Alle Anfragen (Kanzlei) oder nur die von `mandantId`. */
  alle: boolean;
  mandantId: string;
  status?: Status;
  /** Nach wirksamer Einordnung (Entscheidung, sonst gültiger KI-Vorschlag). */
  rechtsgebiet?: Rechtsgebiet;
  dringlichkeit?: Dringlichkeit;
}

export type { AnfrageEingabe };

/**
 * Fachspeicher für einen Benutzer. Der Speicher setzt selbst durch, was der Benutzer sehen und
 * schreiben darf (Memory-Store wie RLS in Supabase), und stempelt die Zeiten. Statusänderungen
 * sind Nebenwirkungen: `anfragen.oeffnen` (`neu → in_pruefung`) und `entscheidungen.create`
 * (→ angenommen | abgelehnt | weitergeleitet). Die Triage ändert den Status nie.
 */
export interface Store {
  anfragen: {
    list(f: AnfrageFilter): Promise<AnfrageRow[]>;
    get(id: string): Promise<AnfrageRow | null>;
    /** Status `neu`, nächste Nummer, Verlauf „eingegangen“. */
    create(mandantId: string, input: AnfrageEingabe): Promise<AnfrageRow>;
    /**
     * Kanzlei öffnet: `neu → in_pruefung` und `geoeffnetVon` (die erste Person bleibt); ein
     * Verlaufseintrag „geoeffnet“ je Person. Entschiedene Anfragen bleiben unverändert.
     * `null` = unbekannte Anfrage.
     */
    oeffnen(id: string, personId: string): Promise<AnfrageRow | null>;
  };
  triagen: {
    /**
     * Neueste Triage der Anfrage. Schreiben kann sie über den Speicher niemand: Jede Triage (beim
     * Anlegen und beim Neustart durch die Kanzlei) speichert der `KiDienst`.
     */
    current(anfrageId: string): Promise<TriageRow | null>;
  };
  entscheidungen: {
    list(anfrageId: string): Promise<EntscheidungRow[]>;
    /**
     * Atomar: wirft `KonfliktError`, wenn die Anfrage schon entschieden oder nicht `neu` /
     * `in_pruefung` ist. Setzt Status (und `zugewiesenAn` bei `weiterleiten`) und Verlauf.
     * `rechtsgebiet` und `dringlichkeit` sind die Angaben der Person; `vorher` bildet der Speicher
     * im selben Schritt aus der neuesten Triage und füllt daraus fehlende Werte (außer beim
     * Ablehnen, `entschiedeneWerte`). So passen beide zusammen, auch wenn gerade eine neue Triage
     * kommt.
     */
    create(input: Omit<EntscheidungRow, 'id' | 'erstelltAm' | 'vorher'>): Promise<EntscheidungRow>;
    /** Alle Entscheidungen, älteste zuerst. */
    listAll(): Promise<EntscheidungRow[]>;
  };
  verlauf: {
    /** Einträge der Anfrage in zeitlicher Reihenfolge. */
    list(anfrageId: string): Promise<VerlaufRow[]>;
  };
  personen: {
    list(): Promise<PersonRow[]>;
    get(id: string): Promise<PersonRow | null>;
  };
}

/** Die Anfrage ist bereits entschieden (oder nicht mehr offen): 409. */
export class KonfliktError extends Error {
  constructor(message: string = BEREITS_ENTSCHIEDEN) {
    super(message);
    this.name = 'KonfliktError';
  }
}

export interface AuthProvider {
  authenticate(bearerToken: string): Promise<AuthUser | null>;
}

export interface StoreContext {
  /** Uhr für Zeitstempel (`AppDeps.now`); Supabase stempelt mit der Uhr der Datenbank. */
  now: () => Date;
}

export type StoreFactory = (user: AuthUser, token: string, ctx: StoreContext) => Store;

/**
 * Eigener Schreibweg der KI mit den geringsten Rechten und der einzige für Triagen: beim Anlegen
 * (statt über den Speicher der Mandant:in) und beim Neustart (die Route prüft vorher
 * `triage:neu_starten`). Personen schreiben so nie selbst einen „KI-Vorschlag“. In Supabase ein
 * technischer Benutzer mit der Rolle `ki_dienst`, der nur Triagen einfügen darf; im Memory-Store ein
 * Schreiber auf demselben Zustand. Wirft `KonfliktError`, wenn die Anfrage schon entschieden ist.
 */
export interface KiDienst {
  speichereTriage(anfrageId: string, e: TriageErgebnis): Promise<TriageRow>;
}

export type KiDienstFactory = (ctx: StoreContext) => KiDienst;

export interface AppDeps {
  auth: AuthProvider;
  stores: StoreFactory;
  ai?: AiProvider;
  /** Suche über die Wissensbasis für die Triage. Ohne `ai` und `retriever` keine Triage. */
  retriever?: Retriever;
  /** Schreibweg jeder Triage. Ohne ihn keine Triage (beim Anlegen nicht, Neustart: 503). */
  kiDienst?: KiDienstFactory;
  /** Uhr für Zeitstempel (Eingang, Verlauf, Entscheidungen, Export). Standard: echte Zeit. */
  now?: () => Date;
  /** „Heute“ für die Triage (Fristen, Prompt). Demo und Seed: der Stichtag. Standard: `now`. */
  heute?: () => Date;
  corsOrigin?: string;
}

/** Hono-Umgebung: was die Middleware an den Request hängt. */
export interface AppEnv {
  Variables: { user: AuthUser; token: string; body: unknown; store: Store };
}
