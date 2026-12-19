# Restaurant platform

White-label ordering for restaurants: a guest app, a restaurant app, and one API. See `PLAN.md`.

## Run it

Needs Node 24 or newer. Postgres is included for development.

```sh
npm install
cp apps/api/.env.example apps/api/.env   # then set OTP_SECRET: openssl rand -hex 32
npm run db                               # keep running in its own terminal
npm run db:setup                         # once, and after pulling new migrations
npm run dev
```

| | Guest app | Restaurant app | Staff login |
|---|---|---|---|
| Lindenhof | http://lindenhof.localhost:5173 | http://lindenhof.localhost:5174 | `owner@lindenhof.test`, `kitchen@lindenhof.test` |
| Mango Tree | http://mango-tree.localhost:5173 | http://mango-tree.localhost:5174 | `owner@mango-tree.test` |

Staff password: `demo-password`. Guests: any valid mobile number, code `123456`.

**With `OTP_MODE=demo`, anyone can log in as any phone number. Use test data only.**

To try the built apps from one process instead: `npm run build && npm start`, then http://lindenhof.localhost:3000 (guests) and http://lindenhof.localhost:3000/staff/.

Try it: open the guest app, order something, then accept it in the restaurant app. Scan or open a table's code under "Tische" to order at a table.

## What is simulated

- **Online payments** (`PAYMENT_MODE=demo`): no money moves.
- **Login codes and customer messages:** nothing is sent. Messages are recorded under "Nachrichten".
- **Cash:** taking cash is recorded, but this is not a certified cash register (TSE). See `PLAN.md`, section 3a.

## Temporary demo on Vercel

1. Import this repository in Vercel. `vercel.json` has the build settings.
2. Under Storage, connect a Neon Postgres database (region Frankfurt) to the project.
3. Add the environment variable `STAFF_PASSWORD` (at least 10 characters).
4. Deploy. Guests are at `/`, staff at `/staff/` with `owner@lindenhof.test`.

The build creates the tables and the demo data. Only Lindenhof is reachable, at the project's production address. Pages refresh every 5 seconds there, because functions cannot keep live connections open.

## Checks

`npm run typecheck`, `npm test` (starts its own temporary Postgres), `npm run build`

## Changing the database

Edit `apps/api/src/db/schema.ts`, run `npm run db:generate -w @trishul/api`, then `npm run db:setup`.

## Adding a restaurant

```sh
npm run restaurant -w @trishul/api -- create --slug adler --name Adler --hostname adler.localhost \
  --street 'Hauptstraße 1' --postal-code 80331 --city München --color '#1d3fa8' \
  --owner-name 'Max Muster' --owner-email max@adler.test
npm run restaurant -w @trishul/api -- suspend --slug adler    # or: activate
```
