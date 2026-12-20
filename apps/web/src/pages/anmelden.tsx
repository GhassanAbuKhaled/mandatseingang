import { useRef, useState, type FormEvent } from 'react';
import { useSession } from '../lib/session.ts';
import { Button } from '../ui/button.tsx';
import { Card } from '../ui/card.tsx';
import { Code } from '../ui/code.tsx';
import { Field, Input } from '../ui/field.tsx';

/** Anmeldung mit E-Mail und Passwort (Supabase-Modus). Im Demo-Modus genügt der Rollenwechsel. */
export function AnmeldenSeite() {
  const session = useSession();
  const [email, setEmail] = useState('');
  const [passwort, setPasswort] = useState('');
  const [feldFehler, setFeldFehler] = useState<{ email?: string; passwort?: string }>({});
  const [fehler, setFehler] = useState<string | null>(null);
  const [sendet, setSendet] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwortRef = useRef<HTMLInputElement>(null);

  if (!session.signIn) {
    return (
      <Card className="mx-auto flex w-full max-w-md flex-col gap-3">
        <title>Anmelden – Mandatseingang</title>
        <h1 className="m-0 text-[28px] font-heading tracking-[-0.02em]">Rolle wählen</h1>
        <p className="m-0 text-[15px] text-muted-2">
          Wählen Sie oben eine Rolle, um die Demo als diese Person zu sehen.
        </p>
      </Card>
    );
  }
  const signIn = session.signIn;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const neu = {
      email: email.trim() ? undefined : 'Bitte geben Sie Ihre E-Mail-Adresse ein.',
      passwort: passwort ? undefined : 'Bitte geben Sie Ihr Passwort ein.',
    };
    setFeldFehler(neu);
    setFehler(null);
    if (neu.email) return emailRef.current?.focus();
    if (neu.passwort) return passwortRef.current?.focus();
    setSendet(true);
    try {
      await signIn(email.trim(), passwort);
    } catch (e) {
      setFehler((e as Error).message);
      setSendet(false);
    }
  }

  const meldung = fehler ?? session.fehler;

  return (
    <Card aria-labelledby="anmelden-titel" className="mx-auto flex w-full max-w-md flex-col gap-5">
      <title>Anmelden – Mandatseingang</title>
      <div className="flex flex-col gap-2">
        <h1
          id="anmelden-titel"
          className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]"
        >
          Anmelden
        </h1>
        <p className="m-0 text-[15px] leading-relaxed text-muted-2">
          Melden Sie sich mit einem lokalen Demo-Konto an: <Code>mara@musterkanzlei.test</Code>,{' '}
          <Code>sven@musterkanzlei.test</Code> oder <Code>paula@musterkanzlei.test</Code>. Das
          Passwort nennt <Code>npm run setup</Code>.
        </p>
      </div>
      {meldung && (
        <p
          role="alert"
          className="m-0 rounded-tile border border-danger-border bg-surface px-4 py-3 text-sm font-medium text-danger"
        >
          {meldung}
        </p>
      )}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="E-Mail-Adresse" error={feldFehler.email}>
          {(control) => (
            <Input
              {...control}
              ref={emailRef}
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label="Passwort" error={feldFehler.passwort}>
          {(control) => (
            <Input
              {...control}
              ref={passwortRef}
              type="password"
              autoComplete="current-password"
              value={passwort}
              onChange={(e) => setPasswort(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" disabled={sendet} className="self-start">
          Anmelden
        </Button>
      </form>
    </Card>
  );
}
