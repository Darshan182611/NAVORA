import { UserRole, UserStatus } from '../../models/User.model';

export interface SeedUserInput {
  name: string;
  email: string;
  plainPassword: string;
  role: UserRole;
  status: UserStatus;
}

export const SEED_USERS: SeedUserInput[] = [
  {
    name: 'Aarav Mehta',
    email: 'viewer@navora.dev',
    plainPassword: 'NavoraViewer#2026',
    role: 'VIEWER',
    status: 'ACTIVE',
  },
  {
    name: 'Priya Nair',
    email: 'support@navora.dev',
    plainPassword: 'NavoraSupport#2026',
    role: 'SUPPORT',
    status: 'ACTIVE',
  },
  {
    name: 'Vikram Rao',
    email: 'admin1@navora.dev',
    plainPassword: 'NavoraAdmin1#2026',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
  {
    name: 'Neha Kapoor',
    email: 'admin2@navora.dev',
    plainPassword: 'NavoraAdmin2#2026',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
];
