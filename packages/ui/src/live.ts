import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';

/** Refetches when the server says something changed, or every few seconds where live connections are not offered. */
export function useLive(path: string, keys: Record<'orders' | 'menu', string[]>) {
  const queryClient = useQueryClient();
  const refresh = useEffectEvent((names: string[]) => { for (const name of names) void queryClient.invalidateQueries({ queryKey: [name] }); });
  useEffect(() => {
    const source = new EventSource(`/api${path}`);
    let dropped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    source.onmessage = ({ data }) => refresh(keys[data as keyof typeof keys] ?? []);
    source.onerror = () => {
      dropped = true;
      // Closed for good, rather than between two tries.
      if (source.readyState === EventSource.CLOSED) timer ??= setInterval(() => { if (!document.hidden) refresh(keys.orders); }, 5_000);
    };
    // Catch up on whatever happened while the connection was down.
    source.onopen = () => { if (dropped) refresh([...keys.orders, ...keys.menu]); dropped = false; };
    return () => { source.close(); clearInterval(timer); };
  }, [path]);
}
