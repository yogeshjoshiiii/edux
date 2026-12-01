import { SchoolRole } from '@prisma/client';
import type { Prisma } from '@prisma/client';

const rolePermissions: Record<SchoolRole, readonly string[]> = {
  OWNER: ['*'],
  ADMIN: [
    'dashboard:read',
    'users:manage',
    'settings:manage',
    'students:read',
    'students:write',
    'students:write:personal',
    'students:write:contact',
    'students:read:contact',
    'students:read:personal',
    'students:read:photo',
    'students:write:photo',
    'students:export',
    'students:fields:manage',
    'staff:read',
    'classes:read',
    'classes:write',
    'attendance:read',
    'attendance:write',
    'grades:read',
    'grades:write',
    'fees:read',
    'fees:write',
    'library:read',
    'library:write',
    'reports:read',
    'reception:read',
    'reception:write',
    'operations:read',
    'operations:write',
    'automation:manage',
    'communications:manage',
  ],
  SCHOOL_ADMIN: [
    'dashboard:read',
    'users:manage',
    'settings:manage',
    'students:read',
    'students:write',
    'students:write:personal',
    'students:write:contact',
    'students:read:contact',
    'students:read:personal',
    'students:read:photo',
    'students:write:photo',
    'students:export',
    'students:fields:manage',
    'staff:read',
    'classes:read',
    'classes:write',
    'attendance:read',
    'attendance:write',
    'grades:read',
    'grades:write',
    'fees:read',
    'library:read',
    'library:write',
    'reports:read',
    'reception:read',
    'reception:write',
    'operations:read',
    'operations:write',
    'automation:manage',
    'communications:manage',
  ],
  TEACHER: [
    'dashboard:read',
    'students:read',
    'staff:self:read',
    'attendance:read',
    'attendance:write',
    'grades:read',
    'grades:write',
    'classes:self:read',
    'classes:read',
  ],
  STUDENT: [
    'dashboard:read',
    'profile:self:read',
    'attendance:self:read',
    'grades:self:read',
    'fees:self:read',
    'library:self:read',
  ],
  PARENT: [
    'dashboard:read',
    'children:self:read',
    'attendance:self:read',
    'grades:self:read',
    'fees:self:read',
    'library:self:read',
  ],
  STUDENT_MANAGER: [
    'dashboard:read',
    'students:read',
    'students:write',
    'classes:read',
    'classes:write',
    'attendance:read',
    'reports:read',
  ],
  LIBRARIAN: [
    'dashboard:read',
    'students:read',
    'library:read',
    'library:write',
  ],
  FINANCE_MANAGER: [
    'dashboard:read',
    'students:read',
    'fees:read',
    'fees:write',
    'reports:read',
  ],
};

export function resolvePermissions(
  role: SchoolRole,
  customPermissions: Prisma.JsonValue | null,
): string[] {
  if (customPermissions === null) {
    return [...rolePermissions[role]];
  }

  if (!Array.isArray(customPermissions)) {
    return [];
  }

  return customPermissions.filter(
    (permission): permission is string => typeof permission === 'string',
  );
}

export function hasPermission(
  permissions: readonly string[],
  requiredPermission: string,
): boolean {
  return permissions.includes('*') || permissions.includes(requiredPermission);
}
