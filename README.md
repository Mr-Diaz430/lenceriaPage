# LenceriaWeb

Boutique lingerie store. Public storefront (catalog, cart, WhatsApp checkout) in Stage 1;
the owner admin panel and order management arrive in Stage 2 and 3.

Every brand value in this repository — store name, WhatsApp number, categories, catalog
products — is **provisional** placeholder data, not real client information. See
`src/config/site.ts` and `src/db/seed.ts`.

## Stack

- Next.js 16 (App Router, Turbopack) + TypeScript + Tailwind CSS 4
- PostgreSQL + Drizzle ORM (`postgres` driver)
- Local database: Docker (see `compose.yml`); production: Neon
- Hosting: Vercel

## Requirements

- Node.js 22.x (the 22 LTS line, pinned in `package.json` `engines.node` and in `.nvmrc`, and the version Vercel builds with) and npm
- Docker Desktop (only for the local database)

## Getting started

```bash
npm install
npm run db:up        # local Postgres in Docker
npm run db:migrate   # apply migrations
npm run db:seed      # provisional catalog so the storefront has something to show
npm run dev
```

Open http://localhost:3000.

## Configuration

Local development needs no database environment file: without `DATABASE_URL` the app connects
to the Docker Postgres from `compose.yml` (`src/db/index.ts`). Next.js loads the app's `.env*`
files itself, and the non-Next entry points (`drizzle-kit`, `npm run db:seed` and
`npm run db:migrate`) load the same files through `src/db/load-env.ts`, so one `DATABASE_URL`
means one database for every entry point. The `@/db` module deliberately loads no env file of
its own: a second loader on that path would change what Vitest and every other `@/db` consumer
resolves, and could point them at another database.

Production requires these variables in Vercel:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled connection string from the Neon project (SSL required) |
| `SITE_URL` | Canonical public base URL of the storefront; the sitemap and robots URLs are built from it |

The app fails loudly at runtime in production when either is missing.

Everything else lives in a single `.env.local` in the repository root. That file lives only on
your machine: `.gitignore` excludes `.env*`, so it is never committed, and the repository ships
no `.env.example` template on purpose. The names and purposes below are the reference.

### Cloudinary (photo uploads)

The owner panel uploads product photos to Cloudinary. These values live in the untracked
`.env.local`. The API secret is server-only: it signs uploads and is never sent to the browser.

| Variable | Purpose |
| --- | --- |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account cloud name; every delivery URL is built from it |
| `CLOUDINARY_API_KEY` | Public API key the browser sends with a direct upload |
| `CLOUDINARY_API_SECRET` | Server-only secret that signs uploads; never exposed or committed |

### Admin access (single account)

The owner panel has one account (S3), protected by a password hash and a signed
http-only session cookie. Both values live in the untracked `.env.local`; they are
never hardcoded and never read in the browser. Generate or reset them with
`npm run admin:credentials`:

```bash
npm run admin:credentials -- "mi-contraseña"   # hash a chosen password
npm run admin:credentials                      # also generates a random one
```

The command prints the two lines to paste into `.env.local` (it writes no file)
and never logs a secret value beyond the generated-password comment. It prints
the values already escaped (`$` becomes `\$`), because `.env.local` expands
`$name` / `${name}` references and would otherwise silently corrupt the hash.
Keep those backslashes: they are required, not something to clean up. Resetting
the password is simply re-running the command with a new password and pasting
the new `ADMIN_PASSWORD_HASH` line.

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD_HASH` | scrypt hash of the owner password, escaped exactly as the generator prints it; verified server-side |
| `ADMIN_SESSION_SECRET` | Server-only HMAC key that signs the session cookie |

## Production

Production is the `main` branch, built and served by Vercel over the Neon database; it is the only
deployed branch. The app reads the variables listed under [Configuration](#configuration), so every
one of them is set per environment in Vercel. `SITE_URL` is the one a deployment cannot run
without: the sitemap and robots routes throw instead of guessing the canonical host.

### No preview deployments

There is no preview environment. `vercel.json` sets `git.deploymentEnabled` to
`{"*": false, "main": true}`, so only a push to `main` produces a deployment and no other branch
builds or reaches the production database. The owner chose this over preview deployments
([`odd/tasks/production-launch.md`](odd/tasks/production-launch.md), L17): rehearsals happen locally
against Docker with `DATABASE_URL="postgres://lenceria:lenceria@localhost:5432/lenceria" npm run build`
and the smoke checklist, never on a hosted preview. The rule lives in `vercel.json` rather than only
in a dashboard toggle, so the reason travels with the code. Because that file defines only
`git.deploymentEnabled`, it does not pin or override the dashboard's framework preset, build command
or output directory.

To confirm the effect after a push to a branch other than `main`, open the Vercel project's
Deployments list: no new deployment appears for that branch and the commit receives no Vercel
deployment. A push or merge to `main` still produces a production deployment.

### Deploying

Migrations and the seed are manual steps around a deploy, never build steps. The build does read
the database: `next build` prerenders `/_not-found`, which queries Postgres, so the build fails
with `ECONNREFUSED` when no database is reachable (the CI workflow provisions a `postgres:17`
service container for exactly this, applies the migrations, and then seeds the provisional
catalog before the integration suites run, all against that throwaway container). What must
stay outside the build is the **migration** —
writing the schema; a migration in the build would run on every deploy, and concurrent deploys
would race on the same schema. The order is:

1. Take a Neon snapshot.
2. Apply the pending migrations with the direct URL, exactly as in [Production database and
   migrations](#production-database-and-migrations).
3. Merge the release commit into `main` and push it; Vercel builds and promotes it to the
   canonical domain.
4. After the build finishes, run the post-build secret check (see the `check:bundle` row in
   [Scripts](#scripts)):

   ```bash
   npm run check:bundle
   ```

`npm run db:seed` is development-only and never runs here: it resets the catalog tables, so it
refuses to run when the resolved database is not a local one (see the same section). The production
catalog is loaded through the owner panel.

### Recovering a bad deploy

- **Roll the code back by redeploying the previous commit.** Vercel keeps earlier deployments, so
  promote the last known-good one instead of reverting the branch by hand.
- **A schema migration is not reversible by a redeploy.** Redeploying older code leaves the schema
  already migrated. Restore the Neon snapshot taken before the migration (the snapshot rule is in
  [Production database and migrations](#production-database-and-migrations)), or ship a new
  migration that reverses it.

### Backups and restore

The Neon free plan's built-in restore window is measured in hours, not days, so it cannot recover a
catalogue mistake noticed days later. The durable answer is a logical backup the owner keeps plus a
rehearsed restore: keep one with `pg_dump` from the direct (non-pooled) connection string, as
migrations do, and restore it into a Neon branch before switching to it. The owner's step-by-step
procedure — where the credential comes from, where to keep the file, and the restore drill — is in
[`docs/owner-runbook.md`](docs/owner-runbook.md#9-guardar-y-recuperar-los-datos-de-tu-tienda).
It is a hand-run procedure: the repository ships no backup script and no scheduled job.

## Production database and migrations

Production runs on Neon. The Vercel deployment uses the pooled connection string in
`DATABASE_URL`; migrations use the direct (non-pooled) connection string, which Neon shows next
to the pooled one.

Apply migrations as an explicit pre-deploy step, from a machine that holds the direct URL:

```bash
DATABASE_URL="postgres://…direct…" npm run db:migrate
```

`npm run db:migrate` refuses to run when the resolved database is not a local one unless
`DATABASE_URL` was supplied explicitly in the environment the command was invoked with. Because
the tooling now loads the same files the app loads, a plain `npm run db:migrate` could otherwise
migrate whatever `.env.local` names — including the remote Neon URL. A URL that came only from a
file is accepted only for `localhost`, `127.0.0.1`, `::1` or the Compose `db` service; a remote
target must be named on the command line as above. The guard reads the effective hosts the
`postgres` driver will use, including a `?host=` query parameter (a comma-separated list is
allowed, and an override that is empty or non-local is refused), not only the URL hostname. An
authority that contains a `#` is refused outright: the driver's own parser does not stop the
authority there, so the fragment could otherwise hide a comma-separated host list. On refusal it
exits non-zero, prints the resolved host and the exact command form to use, opens no connection,
and has no override flag.

The rules:

- Migrations never run during the Vercel build. Every build would run them, and concurrent
deploys (a push while an earlier build is still finishing) would race on the same schema.
- Take a Neon snapshot first, so a bad migration can be rolled back without data loss.
- Keep the direct URL scoped to this command. It is not the pooled `DATABASE_URL` the app uses
and it is never committed.

`npm run db:seed` is a development-only command: it resets the catalog tables and inserts
placeholder products. Against production it would destroy the real catalog and photos with no
undo, so the seed refuses to run when `NODE_ENV` is `production`, when `VERCEL` is set, or when
the resolved database host is not a local one (`localhost`, `127.0.0.1`, `::1`, or the Compose
`db` service). It reads the same effective hosts as the migration guard, so a `?host=` override
that points away from a local host is refused just like a remote authority. It exits non-zero
with that explanation and has no override. The real catalog is loaded through the owner admin
panel, never by seeding.

## Security headers

Every response carries the headers built by `src/lib/security-headers.ts` and wired through the
`headers()` entry in `next.config.ts`:

| Header | Value |
| --- | --- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` |
| `Permissions-Policy` | `camera=(), geolocation=(), microphone=(), payment=()` |

`Strict-Transport-Security` omits `preload` on purpose: preload is a durable owner opt-in, not a
repository decision.

**Content-Security-Policy is intentionally not shipped yet.** A strict policy cannot be proven safe
for this app from a static `headers()` entry:

- Next.js serializes its App Router bootstrap and hydration as **inline scripts**, and Tailwind /
  Next inject **inline styles**, so `script-src`/`style-src` need `'unsafe-inline'` or a per-request
  nonce. `'unsafe-inline'` gives up most of the XSS protection a CSP is for.
- The only nonce path is a **Proxy** file (`src/proxy.ts`) that generates a fresh nonce per request;
  Next.js then applies it to its own scripts. This release adds no Proxy, and the static
  `headers()` config cannot mint a per-request value.
- Product photos load from `res.cloudinary.com`, so any policy's `img-src` must keep agreeing with
  the `images.remotePatterns` entry in `next.config.ts`, and the admin panel uploads to
  `api.cloudinary.com`, which needs `connect-src`.

Shipping a policy we cannot exercise against the storefront, the admin panel and Cloudinary would
risk a broken panel on deploy, which is worse than the missing header. Follow-up: add a
nonce-generating Proxy, keep the routes dynamically rendered, and set `script-src 'self'
'nonce-…' 'strict-dynamic'`, `style-src 'self' 'nonce-…'`, `img-src 'self' data: blob:
https://res.cloudinary.com`, `connect-src 'self' https://api.cloudinary.com`, `object-src 'none'`,
`base-uri 'self'`, `form-action 'self'` and `frame-ancestors 'none'` — then verify all three
surfaces before shipping.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run check:bundle` | Post-build scan of `.next/static` for server-only secret names (`CLOUDINARY_API_SECRET`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`); exits non-zero on a leak. Run after `npm run build` |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate the Next.js route types (`next typegen`), then type-check with `tsc --noEmit`. The generation step is required on a fresh clone, where no `.next/types` exists yet |
| `npm test` | Unit tests (Vitest) |
| `npm run format` | Prettier |
| `npm run db:up` | Start the local Postgres |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations; refuses a file-inherited remote database (see [Production database and migrations](#production-database-and-migrations)) |
| `npm run db:seed` | Reset catalog tables and insert the provisional catalog (local development only; refuses production) |
| `npm run admin:credentials` | Print a fresh session secret and password hash for `.env.local`, already escaped |

## Structure

```
src/app/          routes (storefront)
src/components/   reusable UI and storefront components
src/config/       provisional brand configuration
src/db/           schema, migrations client and development seed
src/lib/          pure helpers (money, sizes, WhatsApp message, order service)
public/seed/      provisional product images
odd/tasks/        work specification for the current stage
```
