import { Navigate, type RouteObject } from 'react-router';
import { Layout } from './layout.tsx';
import { AnfrageDetailSeite } from './pages/anfrage-detail.tsx';
import { EingangSeite } from './pages/eingang.tsx';
import { MandantSeite } from './pages/mandant.tsx';
import { MessungSeite } from './pages/messung.tsx';
import { UeberSeite } from './pages/ueber.tsx';
import { WissenSeite } from './pages/wissen.tsx';
import { FehlerAnzeige } from './shell/fehler-grenze.tsx';
import { NurKanzlei, NurMandant } from './shell/zugriff.tsx';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    // Ohne eigene Fehlerseite zeigt der Router seine englische Entwickler-Meldung.
    errorElement: <FehlerAnzeige />,
    children: [
      {
        index: true,
        element: (
          <NurKanzlei>
            <EingangSeite />
          </NurKanzlei>
        ),
      },
      {
        path: 'anfrage/:id',
        element: (
          <NurKanzlei>
            <AnfrageDetailSeite />
          </NurKanzlei>
        ),
      },
      {
        path: 'wissen',
        element: (
          <NurKanzlei>
            <WissenSeite />
          </NurKanzlei>
        ),
      },
      {
        path: 'messung',
        element: (
          <NurKanzlei>
            <MessungSeite />
          </NurKanzlei>
        ),
      },
      {
        path: 'mandant',
        element: (
          <NurMandant>
            <MandantSeite />
          </NurMandant>
        ),
      },
      { path: 'ueber', element: <UeberSeite /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
