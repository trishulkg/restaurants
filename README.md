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
