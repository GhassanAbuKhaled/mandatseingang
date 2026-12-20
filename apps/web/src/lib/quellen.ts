import { MIT_EINORDNUNG } from 'api/browser';
import type { components } from '@plattform/contract';

type Triage = components['schemas']['Triage'];
type Treffer = components['schemas']['Treffer'];
type Entscheidung = components['schemas']['Entscheidung'];

/** Quellen, auf die sich der Vorschlag stützt: `quellen` und die Quellen der Fristen. */
export function verwendeteQuellen(t: Triage): Set<string> {
  return new Set([...t.quellen, ...t.fristen.flatMap((f) => (f.quelleId ? [f.quelleId] : []))]);
}

/** „Q3“ für die Passage an dritter Stelle der Treffer, sonst `null`. */
export function qNummer(t: Triage, passageId: string): string | null {
  const i = t.treffer.findIndex((h) => h.passageId === passageId);
  return i === -1 ? null : `Q${i + 1}`;
}

/** Kurzer Name einer Quelle: bei Gesetzen der Paragraf („§ 134 GWB“), sonst der Titel. */
export const kurzeQuelle = (h: Treffer) =>
  h.art === 'gesetz' ? (h.titel.split(' – ')[0] ?? h.titel) : h.titel;

/** Host eines Links ohne „www.“, z. B. „gesetze-im-internet.de“. */
export function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * Geht die Entscheidung in den Trainingsdaten-Export ein? Wie `istTrainingsbeispiel` im Server
 * (training.ts): Aktion mit Einordnung, gültiger KI-Vorschlag zur Zeit der Entscheidung (`vorher`
 * vollständig) und vollständige Einordnung. In der API-Antwort fehlen leere Werte.
 */
export const istTrainingsbeispiel = (e: Entscheidung) =>
  MIT_EINORDNUNG.includes(e.aktion) &&
  Boolean(e.vorher.rechtsgebiet && e.vorher.dringlichkeit && e.rechtsgebiet && e.dringlichkeit);
