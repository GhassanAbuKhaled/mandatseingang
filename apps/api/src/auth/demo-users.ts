import type { AuthUser } from '@plattform/auth';

export const DEMO_USERS: readonly AuthUser[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'mara@musterkanzlei.test',
    name: 'Mara Mandantin',
    role: 'mandant',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'sven@musterkanzlei.test',
    name: 'Sven Sachbearbeiter',
    role: 'sachbearbeitung',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'paula@musterkanzlei.test',
    name: 'Paula Partnerin',
    role: 'partner',
  },
];
