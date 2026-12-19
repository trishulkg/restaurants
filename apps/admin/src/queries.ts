import { queryOptions } from '@tanstack/react-query';
import type { MenuCategory, Table, WeeklyHours } from '@trishul/shared';
import { api } from '@trishul/ui';

export const settingsQuery = queryOptions({ queryKey: ['settings'], queryFn: () => api<{ hours: WeeklyHours; prepMinutes: number; orderingPaused: boolean }>('/admin/settings') });
export const menuQuery = queryOptions({ queryKey: ['menu'], queryFn: () => api<MenuCategory[]>('/admin/menu') });
export const tablesQuery = queryOptions({ queryKey: ['tables'], queryFn: () => api<Table[]>('/admin/tables') });
