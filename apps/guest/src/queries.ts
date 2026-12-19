import { queryOptions } from '@tanstack/react-query';
import { isFinished, type Menu, type Order } from '@trishul/shared';
import { api } from '@trishul/ui';

export const menuQuery = queryOptions({ queryKey: ['menu'], queryFn: () => api<Menu>('/menu'), refetchInterval: 60_000 });
export const ordersQuery = queryOptions({ queryKey: ['orders'], queryFn: () => api<Order[]>('/guest/orders') });
export const orderQuery = (id: string) => queryOptions({
  queryKey: ['orders', id], queryFn: () => api<Order>(`/guest/orders/${id}`),
  refetchInterval: (q) => (q.state.data && isFinished(q.state.data.status) ? false : 15_000),
});
