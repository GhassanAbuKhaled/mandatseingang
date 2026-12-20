import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { DataRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { SessionProvider } from './lib/session-provider.tsx';
import type { SessionStore } from './lib/session.ts';
import { FehlerGrenze } from './shell/fehler-grenze.tsx';

/** Sitzung, Datenabfragen und Router. Routen: routes.tsx. Fehler in Seiten fängt der Router
 * (`errorElement`), alles andere die Fehlergrenze. */
export function App({
  store,
  router,
  queryClient,
}: {
  store: SessionStore;
  router: DataRouter;
  queryClient: QueryClient;
}) {
  return (
    <FehlerGrenze>
      <SessionProvider store={store}>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </SessionProvider>
    </FehlerGrenze>
  );
}
