// Prepares a Vercel deployment: updates the database, then writes .vercel/output
// with both built apps as static files and the API as one function.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { connect } from '../src/db/client.ts';
import { migrate } from '../src/db/migrate.ts';
import { hostedConfig } from '../src/hosted.ts';
import { seedDemo } from './demo.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { adminUrl, env } = hostedConfig();
const password = process.env.STAFF_PASSWORD;
if (!password || password.length < 10) throw new Error('Set STAFF_PASSWORD, at least 10 characters. It is the password of the demo staff accounts.');
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
if (!host) throw new Error('VERCEL_PROJECT_PRODUCTION_URL is missing. Turn on "Automatically expose System Environment Variables" in the project settings.');

await migrate(adminUrl, env.DATABASE_URL);
const { db, pool } = connect(adminUrl);
await seedDemo(db, password, host);
await pool.end();

const output = `${root}.vercel/output`;
await rm(output, { recursive: true, force: true });
await cp(`${root}apps/guest/dist`, `${output}/static`, { recursive: true });
await cp(`${root}apps/admin/dist`, `${output}/static/staff`, { recursive: true });

const fn = `${output}/functions/api.func`;
await mkdir(fn, { recursive: true });
await build({
  root: `${root}apps/api`, configFile: false, logLevel: 'warn', ssr: { noExternal: true },
  build: { ssr: 'src/vercel.ts', outDir: fn, emptyOutDir: false, target: 'node24', rollupOptions: { output: { entryFileNames: 'index.mjs' } } },
});
// Without this, Vercel reads the .js files next to index.mjs as CommonJS and the function cannot start.
await writeFile(`${fn}/package.json`, JSON.stringify({ type: 'module' }));
await writeFile(`${fn}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30, regions: ['fra1'] }));
await writeFile(`${output}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '^/(staff/)?assets/.*$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    // A temporary demo does not belong in search results.
    { src: '^/.*$', headers: { 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' }, continue: true },
    { src: '^/api(/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    { src: '^/staff(/.*)?$', dest: '/staff/index.html' },
    { src: '^/.*$', dest: '/index.html' },
  ],
}));
console.log('Vercel output is ready.');
