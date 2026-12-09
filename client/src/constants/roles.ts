import type { User, UserRole } from '../types';

export const ROLES: Record<'ADMIN' | 'MEMBER', UserRole> = {
  ADMIN: 'Admin',
  MEMBER: 'Member',
};

export function isAdmin(user: User | null | undefined): boolean {
  return user?.role === ROLES.ADMIN;
}

export function isMember(user: User | null | undefined): boolean {
  return user?.role === ROLES.MEMBER;
}
