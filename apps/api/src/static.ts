import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Serves the built apps, so one process is enough to run everything. */
export async function serveApps(app: FastifyInstance) {
  for (const [name, prefix] of [['guest', '/'], ['admin', '/staff/']] as const) {
    const root = fileURLToPath(new URL(`../../${name}/dist`, import.meta.url));
    if (!existsSync(root)) throw new Error(`apps/${name} is not built. Run npm run build first.`);
    await app.register(async (scope) => {
      await scope.register(fastifyStatic, {
        root, prefix, wildcard: false, cacheControl: false, decorateReply: true,
        // Built files carry a hash in their name; index.html names the current ones.
        setHeaders: (res, path) => { res.header('cache-control', path.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable'); },
      });
      // Paths inside an app, such as /orders, load its page and are routed there.
      scope.get(`${prefix}*`, (request, reply) => {
        if (request.url.startsWith('/api/') || /\.\w+$/.test(request.url.split('?')[0]!)) return reply.status(404).send({ error: 'not_found' });
        return reply.sendFile('index.html');
      });
    });
  }
  app.get('/staff', (_request, reply) => reply.redirect('/staff/'));
}
