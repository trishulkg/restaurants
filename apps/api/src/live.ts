import type { FastifyReply } from 'fastify';

type Topic = 'orders' | 'menu';
interface Listener { restaurantId: string; customerId: string | null; staff: boolean; reply: FastifyReply }

/**
 * Tells open pages that something changed; they then fetch it again with their
 * own login, so no data travels here. Works within one API process. Pages also
 * poll, so with several processes updates arrive later, but still arrive.
 */
export function createLive(enabled = true) {
  const listeners = new Set<Listener>();
  const heartbeat = setInterval(() => { for (const l of listeners) l.reply.raw.write(': \n\n'); }, 25_000);
  heartbeat.unref();

  return {
    open(listener: Listener) {
      const { reply } = listener;
      // 204 tells the browser to stop asking; pages then poll.
      if (!enabled) return reply.status(204).send();
      reply.hijack();
      reply.raw.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      reply.raw.write('retry: 3000\n\n');
      listeners.add(listener);
      reply.raw.on('close', () => listeners.delete(listener));
    },
    /** Call after the change is committed. Order changes reach staff and the order's own guest. */
    tell(restaurantId: string, topic: Topic, customerId: string | null = null) {
      for (const l of listeners) {
        if (l.restaurantId !== restaurantId) continue;
        if (topic === 'orders' && !l.staff && (!customerId || l.customerId !== customerId)) continue;
        l.reply.raw.write(`data: ${topic}\n\n`);
      }
    },
    close() {
      clearInterval(heartbeat);
      for (const l of listeners) l.reply.raw.end();
    },
  };
}
export type Live = ReturnType<typeof createLive>;
