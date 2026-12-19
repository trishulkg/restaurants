import type { StaffRole } from './api.ts';

export const PERMISSIONS = {
  'orders.progress': ['owner', 'manager', 'cashier', 'kitchen'],
  'menu.availability': ['owner', 'manager', 'cashier', 'kitchen'],
  'orders.manage': ['owner', 'manager', 'cashier'],
  'payments.take': ['owner', 'manager', 'cashier'],
  'payments.refund': ['owner', 'manager'],
  'menu.edit': ['owner', 'manager'],
  'tables.edit': ['owner', 'manager'],
  'customers.view': ['owner', 'manager'],
  'messages.edit': ['owner', 'manager'],
  'reports.view': ['owner', 'manager'],
  'settings.edit': ['owner'],
  'staff.edit': ['owner'],
} as const satisfies Record<string, readonly StaffRole[]>;
export type Permission = keyof typeof PERMISSIONS;

export const can = (role: StaffRole, permission: Permission) => (PERMISSIONS[permission] as readonly StaffRole[]).includes(role);
