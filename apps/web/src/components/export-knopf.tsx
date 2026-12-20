import { Download } from 'lucide-react';
import { useState } from 'react';
import { problemDetail } from '../lib/anfragen.ts';
import { useApi } from '../lib/session.ts';
import { Button } from '../ui/button.tsx';

/** Lädt die Trainingsdaten (`/training/export`, JSON Lines) als Datei herunter. Nur Partnerin. */
export function ExportKnopf() {
  const api = useApi();
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState('');
  const [fehler, setFehler] = useState('');

  async function exportieren() {
    setLaeuft(true);
    setMeldung('');
    setFehler('');
    try {
      const { data, error, response } = await api.GET('/training/export', { parseAs: 'text' });
      if (data === undefined) {
        setFehler(problemDetail(error) ?? 'Der Export ist fehlgeschlagen.');
        return;
      }
      const zeilen = data.split('\n').filter((z) => z.trim()).length;
      if (zeilen === 0) {
        setMeldung('Noch keine Entscheidung taugt als Trainingsbeispiel.');
        return;
      }
      const name =
        /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ??
        'trainingsdaten.jsonl';
      const url = URL.createObjectURL(new Blob([data], { type: 'application/x-ndjson' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMeldung(
        `${zeilen} ${zeilen === 1 ? 'Trainingsbeispiel' : 'Trainingsbeispiele'} exportiert (${name}).`,
      );
    } catch {
      setFehler('Der Export ist fehlgeschlagen. Bitte versuchen Sie es erneut.');
    } finally {
      setLaeuft(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="neutral" onClick={() => void exportieren()} disabled={laeuft}>
        <Download aria-hidden="true" size={16} strokeWidth={2} />
        Trainingsdaten exportieren (JSONL)
      </Button>
      <span className="text-[13px] text-muted">
        Enthält die Anfragetexte im Wortlaut – im Betrieb vorher pseudonymisieren.
      </span>
      <span role="status" className="text-[13px] text-muted">
        {meldung}
      </span>
      {fehler && (
        <span role="alert" className="text-[13px] font-medium text-danger">
          {fehler}
        </span>
      )}
    </div>
  );
}
