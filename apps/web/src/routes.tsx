import { Navigate, type RouteObject } from 'react-router';
import { Layout } from './layout.tsx';
import { NotizenSeite } from './pages/notizen.tsx';
import { StartSeite } from './pages/start.tsx';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <StartSeite /> },
      { path: 'notizen', element: <NotizenSeite /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
