import type { components } from '@plattform/contract';
import { tageZwischen } from 'api/browser';

type AnfrageKurz = components['schemas']['AnfrageKurz'];

export type NaechsteFrist =
  | { art: 'datum'; datum: string; tage: number; kurz: string }
  | { art: 'ohneDatum'; kurz: string }
  | { art: 'keine' }
  | { art: 'manuell' };

/**
 * „Nächste Frist“ einer Zeile: die früheste datierte Frist ab `heute` (`JJJJ-MM-TT`, bei gleichem
 * Datum die erste); sonst eine Frist ohne Datum; sonst keine. Ohne verwendbaren KI-Vorschlag:
 * manuell (eine Person prüft die Fristen selbst).
 */
export function naechsteFrist(e: AnfrageKurz, heute: string): NaechsteFrist {
  if (e.kiStatus === 'ungueltig' || e.kiStatus === 'fehlt') return { art: 'manuell' };
  const fristen = e.fristen ?? [];
  let beste: { datum: string; kurz: string } | null = null;
  for (const f of fristen) {
    if (f.datum && f.datum >= heute && (!beste || f.datum < beste.datum)) {
      beste = { datum: f.datum, kurz: f.kurz };
    }
  }
  if (beste) return { art: 'datum', ...beste, tage: tageZwischen(heute, beste.datum) };
  const ohneDatum = fristen.find((f) => !f.datum);
  return ohneDatum ? { art: 'ohneDatum', kurz: ohneDatum.kurz } : { art: 'keine' };
}

/** „in 4 Tagen“, „in 1 Tag“, „heute“. */
export const inTagen = (tage: number) =>
  tage === 0 ? 'heute' : tage === 1 ? 'in 1 Tag' : `in ${tage} Tagen`;

/** Fristen in höchstens so vielen Tagen zählen als „bald“. */
export const BALD_TAGE = 7;

/** Die vier Zähler über dem Eingang (immer über alle Anfragen, nicht über die gefilterten). */
export function zaehleEingang(eintraege: readonly AnfrageKurz[], heute: string) {
  return {
    neuUngeoeffnet: eintraege.filter((e) => e.status === 'neu' && !e.geoeffnetVon).length,
    dringlichHoch: eintraege.filter((e) => e.dringlichkeit === 'hoch').length,
    fristBald: eintraege.filter((e) => {
      const f = naechsteFrist(e, heute);
      return f.art === 'datum' && f.tage <= BALD_TAGE;
    }).length,
    kiUnbrauchbar: eintraege.filter((e) => e.kiStatus === 'ungueltig').length,
  };
}

/** Freitextsuche über Betreff, Mandant:in und Unternehmen (Groß-/Kleinschreibung egal). */
export function passtZurSuche(e: AnfrageKurz, suche: string): boolean {
  const q = suche.trim().toLocaleLowerCase('de');
  if (!q) return true;
  return [e.betreff, e.mandant?.name, e.unternehmen].some((feld) =>
    feld?.toLocaleLowerCase('de').includes(q),
  );
}
