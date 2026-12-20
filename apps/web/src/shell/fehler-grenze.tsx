import { Component, type ReactNode } from 'react';

/** Deutsche Fehlerseite: für den Router (`errorElement`) und die Fehlergrenze um die ganze App. */
export function FehlerAnzeige() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-3 px-6 py-16 text-ink">
      <title>Fehler – Prototyp-Starter</title>
      <h1 className="m-0 text-[28px] font-heading tracking-[-0.02em]">
        Hier ist etwas schiefgegangen.
      </h1>
      <p className="m-0 text-[15px] leading-relaxed text-muted-2">
        Bitte laden Sie die Seite neu. Bleibt der Fehler, steht die Ursache in der Konsole des
        Browsers.
      </p>
      <a href="#/" className="text-sm font-semibold">
        Zur Startseite
      </a>
    </main>
  );
}

/** Fängt Fehler beim Darstellen, die nicht schon der Router abfängt, und zeigt `FehlerAnzeige`. */
export class FehlerGrenze extends Component<{ children: ReactNode }, { fehler: boolean }> {
  override state = { fehler: false };

  static getDerivedStateFromError() {
    return { fehler: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
  }

  override render() {
    return this.state.fehler ? <FehlerAnzeige /> : this.props.children;
  }
}
