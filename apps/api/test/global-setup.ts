import EmbeddedPostgres from 'embedded-postgres';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import { migrate } from '../src/db/migrate.ts';

declare module 'vitest' {
  interface ProvidedContext { adminUrl: string; appUrl: string }
}

/** Starts a throwaway Postgres for the test run. */
export default async function setup(project: TestProject) {
  const dir = await mkdtemp(join(tmpdir(), 'restaurant-test-'));
  const port = 54330;
  const server = new EmbeddedPostgres({
    databaseDir: join(dir, 'db'), port, user: 'postgres', password: 'postgres', persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {},
  });
  await server.initialise();
  await server.start();
  await server.createDatabase('test');
  const adminUrl = `postgres://postgres:postgres@127.0.0.1:${port}/test`;
  const appUrl = `postgres://app_user:app_password@127.0.0.1:${port}/test`;
  await migrate(adminUrl, appUrl);
  project.provide('adminUrl', adminUrl);
  project.provide('appUrl', appUrl);
  return async () => {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  };
}
