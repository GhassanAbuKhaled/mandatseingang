import type { AuthUser } from '@plattform/auth';

export const DEMO_USERS: readonly AuthUser[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'mandant@demo.local',
    name: 'Demo-Mandant',
    role: 'mandant',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'sachbearbeitung@demo.local',
    name: 'Demo-Sachbearbeitung',
    role: 'sachbearbeitung',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'partner@demo.local',
    name: 'Demo-Partner',
    role: 'partner',
  },
];
