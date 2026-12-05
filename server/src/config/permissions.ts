import { UserRole } from '../models/User.model';

export type Permission =
  | 'products:read'
  | 'products:compare'
  | 'transactions:read'
  | 'payments:retry:request'
  | 'payments:retry:approve';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  VIEWER: ['products:read', 'products:compare', 'transactions:read'],
  SUPPORT: [
    'products:read',
    'products:compare',
    'transactions:read',
    'payments:retry:request',
  ],
  ADMIN: [
    'products:read',
    'products:compare',
    'transactions:read',
    'payments:retry:request',
    'payments:retry:approve',
  ],
} as const;

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const allowed = ROLE_PERMISSIONS[role];
  return Array.isArray(allowed) && allowed.includes(permission);
}

export function getPermissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}
