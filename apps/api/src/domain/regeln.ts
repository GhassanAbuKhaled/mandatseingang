// Fachregeln für Entscheidungen. Gelten im Memory-Store und (gespiegelt als Trigger) in Supabase.
import type { components } from '@plattform/contract';
import type { Aktion, Einordnung, EntscheidungRow, Status, TriageRow } from './types.ts';

export type EntscheidungNeu = components['schemas']['EntscheidungNeu'];

export const REGEL_KORRIGIEREN = 'Für „korrigieren“ fehlt Rechtsgebiet oder Dringlichkeit.';
export const REGEL_ABLEHNEN = 'Für „ablehnen“ ist eine Begründung nötig.';
export const REGEL_WEITERLEITEN = 'Für „weiterleiten“ fehlt eine gültige Person aus der Kanzlei.';
export const REGEL_AN_NUR_WEITERLEITEN = 'Ein Ziel („an“) gibt es nur beim Weiterleiten.';

/** Meldung bei einer zweiten Entscheidung (409). */
export const BEREITS_ENTSCHIEDEN = 'Diese Anfrage ist bereits entschieden.';

/**
 * Prüft die bedingten Pflichtfelder je Aktion (der Vertrag prüft nur Form und Werte). Liefert die
 * deutsche Regel als Text oder `null`, wenn alles passt.
 */
export function pruefeEntscheidung(
  input: EntscheidungNeu,
  ctx: { kanzleiIds: readonly string[] },
): string | null {
  switch (input.aktion) {
    case 'annehmen':
      return null;
    case 'korrigieren':
      return input.rechtsgebiet || input.dringlichkeit ? null : REGEL_KORRIGIEREN;
    case 'ablehnen':
      return input.begruendung?.trim() ? null : REGEL_ABLEHNEN;
    case 'weiterleiten':
      return input.an && ctx.kanzleiIds.includes(input.an) ? null : REGEL_WEITERLEITEN;
  }
}

/** Status nach der Entscheidung; `korrigieren` nimmt mit den korrigierten Werten an. */
export const STATUS_NACH_AKTION: Readonly<Record<Aktion, Status>> = {
  annehmen: 'angenommen',
  korrigieren: 'angenommen',
  ablehnen: 'abgelehnt',
  weiterleiten: 'weitergeleitet',
};

/** Nur aus diesen Status darf entschieden (und die Triage neu gestartet) werden. */
export const OFFENE_STATUS: readonly Status[] = ['neu', 'in_pruefung'];

export const istOffen = (status: Status) => OFFENE_STATUS.includes(status);

/** Einordnung des KI-Vorschlags; ohne gültige Triage beides `null`. */
export function kiEinordnung(triage: TriageRow | null): Einordnung {
  return triage?.gueltig
    ? { rechtsgebiet: triage.antwort.rechtsgebiet, dringlichkeit: triage.antwort.dringlichkeit }
    : { rechtsgebiet: null, dringlichkeit: null };
}

/** Angaben der Person zur Entscheidung (Werte fehlen oder sind `null`). */
export interface Angaben {
  aktion: Aktion;
  rechtsgebiet?: Einordnung['rechtsgebiet'] | undefined;
  dringlichkeit?: Einordnung['dringlichkeit'] | undefined;
}

/**
 * Werte, die mit der Entscheidung gespeichert werden: die Angaben der Person, fehlende aus dem
 * KI-Vorschlag (`vorher`). Beim Ablehnen nur, was die Person angibt. Wenden die Speicher an (in
 * Supabase der Trigger der Entscheidungen), im selben Schritt, in dem sie `vorher` bilden.
 */
export function entschiedeneWerte<T extends Angaben>(input: T, vorher: Einordnung): Einordnung {
  if (input.aktion === 'ablehnen') {
    return { rechtsgebiet: input.rechtsgebiet ?? null, dringlichkeit: input.dringlichkeit ?? null };
  }
  return {
    rechtsgebiet: input.rechtsgebiet ?? vorher.rechtsgebiet,
    dringlichkeit: input.dringlichkeit ?? vorher.dringlichkeit,
  };
}

/** Wirksame Einordnung je Feld: Werte der Entscheidung, sonst der gültige KI-Vorschlag. */
export function wirksameEinordnung(
  triage: TriageRow | null,
  entscheidung: EntscheidungRow | null,
): Einordnung {
  const ki = kiEinordnung(triage);
  return {
    rechtsgebiet: entscheidung?.rechtsgebiet ?? ki.rechtsgebiet,
    dringlichkeit: entscheidung?.dringlichkeit ?? ki.dringlichkeit,
  };
}
