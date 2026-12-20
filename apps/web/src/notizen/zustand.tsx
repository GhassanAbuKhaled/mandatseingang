import { Button } from '../ui/button.tsx';

/** Laden, Fehler oder leer: gemeinsame Anzeigen für Notizlisten. */
export function ListenZustand({
  laedt,
  fehler,
  leer,
  onErneut,
}: {
  laedt: boolean;
  fehler: string | null;
  leer: boolean;
  onErneut: () => void;
}) {
  if (laedt) return <p className="m-0 text-sm text-muted">Notizen werden geladen …</p>;
  if (fehler) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
        <span>{fehler}</span>
        <Button variant="secondary" onClick={onErneut}>
          Erneut versuchen
        </Button>
      </div>
    );
  }
  if (leer)
    return <p className="m-0 text-sm text-muted">Noch keine Notizen. Legen Sie die erste an.</p>;
  return null;
}
