import { useState } from 'react';
import { useNotizAnlegen } from './abfragen.ts';
import { pruefeInhalt, pruefeTitel } from './regeln.ts';

/** Formularzustand für eine neue Notiz: prüft wie der Vertrag, sendet nur gültige Eingaben. */
export function useNotizEingabe() {
  const anlegen = useNotizAnlegen();
  const [titel, setTitelWert] = useState('');
  const [inhalt, setInhaltWert] = useState('');
  const [titelFehler, setTitelFehler] = useState<string | null>(null);
  const [inhaltFehler, setInhaltFehler] = useState<string | null>(null);

  return {
    titel,
    inhalt,
    titelFehler,
    inhaltFehler,
    serverFehler: anlegen.error?.message ?? null,
    speichert: anlegen.isPending,
    setTitel(wert: string) {
      setTitelWert(wert);
      if (titelFehler) setTitelFehler(pruefeTitel(wert)); // Meldung verschwindet, sobald es passt
    },
    setInhalt(wert: string) {
      setInhaltWert(wert);
      if (inhaltFehler) setInhaltFehler(pruefeInhalt(wert));
    },
    /** Liefert das erste ungültige Feld (für den Fokus) oder `null`, wenn gespeichert wurde. */
    async absenden(): Promise<'titel' | 'inhalt' | 'server' | null> {
      const tf = pruefeTitel(titel);
      const inf = pruefeInhalt(inhalt);
      setTitelFehler(tf);
      setInhaltFehler(inf);
      if (tf) return 'titel';
      if (inf) return 'inhalt';
      try {
        await anlegen.mutateAsync({ titel: titel.trim(), inhalt });
      } catch {
        return 'server'; // Meldung steht in serverFehler
      }
      setTitelWert('');
      setInhaltWert('');
      return null;
    },
  };
}
