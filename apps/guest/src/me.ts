import { queryOptions } from '@tanstack/react-query';
import type { Customer } from '@trishul/shared';
import { fetchMe } from '@trishul/ui';

export const meQuery = queryOptions({ queryKey: ['me'], queryFn: () => fetchMe<Customer>('/guest/me') });
