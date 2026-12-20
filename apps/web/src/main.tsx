import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { QueryClient } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter } from 'react-router';
import { App } from './app.tsx';
import { routes } from './routes.tsx';
import type { SessionStore } from './lib/session.ts';

// Nur einer der beiden Wege landet im Bundle: Die Demo bringt API und Speicher mit, der
// Supabase-Modus supabase-js. Die Bedingung steht bewusst hier (nicht `isDemo` aus env.ts), damit
// der Bundler den anderen Zweig sicher entfernt.
async function sitzung(): Promise<SessionStore> {
  if (import.meta.env.VITE_DEMO === 'true') {
    return (await import('./lib/demo-session.ts')).createDemoSession();
  }
  return (await import('./lib/supabase-session.ts')).createSupabaseSession();
}

const root = createRoot(document.getElementById('root')!);

sitzung()
  .then((store) => {
    // Hash-Router: Deep Links funktionieren auch auf GitHub Pages (ohne Server-Weiterleitung).
    const router = createHashRouter(routes);
    // Ein Wiederholungsversuch genügt: „nicht erreichbar“ soll schnell sichtbar werden.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
    root.render(
      <StrictMode>
        <App store={store} router={router} queryClient={queryClient} />
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    root.render(
      <p style={{ padding: 32, fontFamily: 'system-ui' }}>
        Die Anwendung konnte nicht starten. Bitte laden Sie die Seite neu.
      </p>,
    );
  });
