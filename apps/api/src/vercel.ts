import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from './app.ts';
import { connect } from './db/client.ts';
import { hostedConfig } from './hosted.ts';

const { env } = hostedConfig();
const app = await buildApp({ env, db: connect(env.DATABASE_URL).db, logger: true, serverless: true });
await app.ready();

export default (request: IncomingMessage, response: ServerResponse) => { app.server.emit('request', request, response); };
