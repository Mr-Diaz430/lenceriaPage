# Production launch — v1 go-live (WhatsApp only)

Take the storefront built across stages 1-4 (currently on `feat/stage-4-admin-tables`) to a real
production launch on Vercel + Neon: real brand content, hardened auth and secrets, legal pages,
a safe migration and seed procedure, observability, backups and an owner handoff. This document is
the launch plan (`S2`): it records what is verified, what must be done, and who owns each task.

## Verified baseline

- Stack: Next.js 16.5.3 App Router + React 19.3.1 + Tailwind 4.3.5 + Turbopack; Drizzle ORM 0.45.4 over the `postgres` 4.3.0 driver (`package.json`, `next.config.ts` with `cacheComponents: false`).
- Database: PostgreSQL schema in `src/db/schema.ts`, migrations `drizzle/0000`-`0003`, config `drizzle.config.ts` resolving the URL through `src/db/index.ts`.
- Connection resolution: `src/db/index.ts` falls back to `postgres://lenceria:lenceria@localhost:5432/lenceria` (matching `compose.yml`) and throws when `VERCEL` is set without `DATABASE_URL`.
- Seed: `src/db/seed.ts` runs via `npm run db:seed`, resets the catalog tables, and inserts placeholder products with placeholder images in `public/seed/*.svg`.
- Provisional brand: name "LenceriaWeb" and WhatsApp "+543814728682" are single-sourced in `src/config/site.ts`; README states "Every brand value in this repository ... is **provisional**".
- Scripts in `package.json`: `dev`, `build`, `check:bundle`, `start`, `lint`, `format`, `typecheck`, `test`, `test:watch`, `db:generate`, `db:migrate`, `db:seed`, `db:up`, `db:down`, `admin:credentials`.
- Tests: Vitest (`vitest.config.ts`) includes `src/**/*.test.ts`; `*.integration.test.ts` suites (for example `src/lib/orders.integration.test.ts`) connect to a real Postgres through `databaseUrl()`.
- Git: branches `main` plus `feat/stage-1-storefront` … `feat/stage-4-admin-tables`; `main` is at `68743c5`, fast-forwarded from `efe7a2b` by T2 (L3); the work units of this session live on `feat/stage-4-admin-tables` and are not yet on `main`; no tag exists because the release tag was deferred to T15; the plan document is tracked, committed in `6e41968`, and this session's work sits on `feat/stage-4-admin-tables` ahead of `main`.
- `verify:` Commit `745d538` (T22) makes the session verification require the owner subject, not only a valid signature; the candidate `68743c5..745d538` passed the native review on the first pass with no correction (L11).
- CI: `.github/workflows/ci.yml` (T4, `f4a9dc9`) runs one job on push and pull request to `main` with a `postgres:17` service container: install (`npm ci`), typecheck, lint, migrate (`npm run db:migrate`), test and build. It has not run on GitHub yet because nothing has been pushed.
- Env names documented in README: `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, `SITE_URL` (the canonical public base URL that sitemap and robots entries are built from, with no domain hardcoded); `.gitignore` excludes `.env*`.
- Auth: single account with a scrypt hash and an HMAC-signed http-only cookie (`src/lib/auth.ts`: `httpOnly`, path `/`, `sameSite: "lax"`, `secure` parameterized, 30-day `maxAge`); the failed-login throttle allows 5 attempts per 15 minutes per client key and is stored in the `login_attempts` table (`src/db/schema.ts`, migration `drizzle/0003_boring_thing.sql`), so it holds across serverless instances.
- Routes: storefront `buscar`, `carrito`, `categoria/[slug]`, `checkout`, `envios-y-cambios`, `pedido/[code]`, `producto/[slug]`, `quienes-somos`, `terminos`, `privacidad`, `arrepentimiento`, plus admin login and panel; the footer links `quienes-somos`, `envios-y-cambios`, `terminos`, `privacidad` and `arrepentimiento` (`src/components/store/Footer.tsx`).
- `verify:` No Vercel project, domain or Neon project configuration exists in the repository; deployment settings must be confirmed in the Vercel and Neon dashboards.
- `verify:` `public/seed/*.svg` placeholders and the provisional `src/config/site.ts` values are still live; the real owner data is not in the repository.
- Storefront metadata routes: `src/app/sitemap.ts` and `src/app/robots.ts` exist and are generated from the catalog (`src/lib/sitemap.ts`); the canonical base URL comes from the `SITE_URL` environment variable (no domain is hardcoded) and `siteBaseUrl` in `src/lib/sitemap.ts` throws in a deployment when `SITE_URL` is missing.

## Specs

- **S1** — v1 sells through WhatsApp only. Verbatim: "Solo WhatsApp, sin pasarela". No payment gateway and no payment webhooks ship in this release; checkout keeps writing the order and opening the WhatsApp deep link (`src/app/actions/checkout.ts`, `src/lib/whatsapp.ts`).
- **S2** — The launch plan lives in this document. Verbatim: "Escribir el plan como documento en odd/". Scope, non-goals, tasks and evidence stay in `odd/tasks/production-launch.md`; the file is append-only and updated as tasks complete.
- **S3** — Branch consolidation. `feat/stage-1-storefront` through `feat/stage-4-admin-tables` are merged into `main` in order by fast-forward, `main` is the only deployed branch, and the release is tagged at launch.
- **S4** — Quality gates on `main`: `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` each exit 0, and the observed command output is recorded in this document.
- **S5** — CI. A GitHub Actions workflow runs install, typecheck, lint, unit tests, the production build, and the `*.integration.test.ts` suites against a Postgres service container, on every push and pull request.
- **S6** — Neon provisioning. A production project plus a preview branch strategy exist; the pooled connection string fills `DATABASE_URL` per environment, and the direct (non-pooled) URL is kept for migrations.
- **S7** — Vercel provisioning. A project linked to `main` sets every documented variable per environment: `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, and `SITE_URL` (the canonical public base URL; the sitemap and robots URLs are built from it, and the app throws instead of guessing when it is missing in a deployment).
- **S8** — Domain and TLS. The real domain points at the deployment through DNS, HTTP redirects to the canonical host, and TLS is verified valid on the canonical host.
- **S9** — Migration procedure and seed safety. Production migrations run through `npm run db:migrate` with the direct Neon URL as an explicit pre-deploy step, never during the Vercel build; a snapshot is taken first; `npm run db:seed` refuses to run against production because it resets catalog tables.
- **S10** — Real content. Replace every provisional brand value with the owner's real name, WhatsApp number, categories, products and Cloudinary photos (`src/config/site.ts`, and the catalog through the admin panel or `src/db/seed.ts`), and remove the placeholder `public/seed/*.svg` images.
- **S11** — Auth and secret hardening. Session cookie flags stay correct in production, login rate limiting covers the deployed account, server actions carry CSRF protection, security headers are set, installed dependencies are audited, and a bundle check proves `CLOUDINARY_API_SECRET` and the other secrets never reach the client bundle.
- **S12** — Legal pages. The storefront's legal pages are added and linked from the footer. Verbatim: "Los redacto yo y los revisás" — the parent drafts the legal texts and the owner reviews them before launch; the exact pages and wording are not fixed in this document.
- **S13** — Observability. Error tracking, uptime monitoring and database alerts are configured and reach the owner.
- **S14** — Backups and restore drill. Neon backups or point-in-time recovery are configured and one documented restore drill is executed with its observed result recorded.
- **S15** — Rehearsal and smoke checklist. The full flow is rehearsed on a preview deployment and the production smoke checklist (home, category, product, cart, checkout, order page, admin login, WhatsApp link) passes.
- **S16** — Launch. `main` is deployed to production, the admin credentials are rotated, the sitemap is submitted, and `v1.0.0` is tagged.
- **S17** — Owner handoff. An owner runbook plus a README production section document how to run the store, upload products, reset the password and recover from an incident.
- **S18** — Search-engine discovery. The application generates a sitemap and a robots output covering the indexed storefront routes and excluding archived categories, instead of a hand-maintained or assumed file.
- **S19** — Login throttling must hold across serverless instances and must not depend on per-process memory: a module-scope in-memory `Map` gives each instance its own counter and a redeploy resets it, so the deployed account must not rely on it. The module-scope in-memory limiter in `src/app/actions/auth.ts` was the defect T18 removed.
- **S20** — Server actions carry verified CSRF protection, and the installed dependency tree has a recorded audit result.
- **S21** — `verifySession` in `src/lib/auth.ts` proves that a session was validly signed; it must also prove the signed subject is the owner, so a future second subject cannot inherit the panel by accident.
- **S22** — Every non-blocking finding of the native review is either fixed in a named follow-up task or explicitly accepted with a stated reason; none is silently dropped. A follow-up task names the finding ids it covers.

## Tasks

- [x] T1 — Freeze the v1 scope and record non-goals | Spec: S1, S2 | Route: human | Commit: — (human decision)
- [x] T2 — Consolidate the stage branches into main, with the release tag deferred to T15 | Spec: S3 | Route: writer | Commit: 68743c5 (fast-forward of main, no new commit)
- [x] T3 — Get typecheck, lint, unit tests and the production build green on main, recording the observed command output | Spec: S4 | Route: writer | Commit: recorded in L4
- [x] T4 — Add GitHub Actions CI covering install, typecheck, lint, unit tests, production build, and the integration suites against a Postgres service container | Spec: S5 | Route: writer | Commit: f4a9dc9
- [ ] T5 — Provision the Neon production project plus a preview branch strategy, and record the pooled and direct connection strings | Spec: S6 | Route: human | Commit: —
- [x] T6 — Create the Vercel project linked to main and set every environment variable per environment | Spec: S7 | Route: human | Commit: — (owner; evidence in L15)
- [ ] T7 — Point the real domain at the deployment with DNS, canonical redirects and TLS verification | Spec: S8 | Route: human | Commit: —
- [x] T8 — Define the production migration procedure (direct URL, explicit pre-deploy step, never during build, snapshot first) and make db:seed refuse to run against production | Spec: S9 | Route: writer | Commit: 63c809a
- [ ] T9 — Replace the provisional brand data with the owner's real name, WhatsApp number, categories, products and Cloudinary photos, and remove the placeholder seed images | Spec: S10 | Route: human | Commit: —
- [x] T10 — Add response security headers and prove server-only secrets stay off the client bundle | Spec: S11 | Route: writer | Commit: 63ee4f5
- [x] T11 — Add the legal pages, linked from the footer | Spec: S12 | Route: writer | Commit: 50ff095
- [ ] T12 — Add error tracking, uptime monitoring and database alerts | Spec: S13 | Route: writer | Commit: —
- [ ] T13 — Configure backups or point-in-time recovery and run one documented restore drill | Spec: S14 | Route: human | Commit: —
- [ ] T14 — Rehearse locally against Docker and run the production smoke checklist | Spec: S15 | Route: verify | Commit: — (rewritten by the owner's decision in L17; the build half is verified, the browser checklist is not)
- [ ] T15 — Launch: deploy main, rotate the admin credentials, submit the sitemap generated by T17, tag v1.0.0 | Spec: S16 | Route: human | Commit: —
- [x] T16 — Write the owner runbook and the README production section | Spec: S17 | Route: writer | Commit: 70d6ff2
- [x] T17 — Add sitemap and robots route generation for the storefront, excluding archived category pages | Spec: S18 | Route: writer | Commit: 9993c57, plus e4acdad for the legal routes
- [x] T18 — Add a login throttle that survives serverless, backed by the database | Spec: S19 | Route: writer | Commit: d868702
- [x] T19 — Verify CSRF protection on server actions and run a dependency audit | Spec: S20 | Route: writer | Commit: — (audit only, no code change; evidence in L10)
- [ ] T20 — Fill the seller's legal identity in src/config/legal.ts before launch | Spec: S12 | Route: human | Commit: —
- [x] T21 — Pin the nested esbuild to a patched version through npm overrides and re-verify db:generate and db:migrate | Spec: S20 | Route: writer | Commit: cc70bab
- [x] T22 — Require the owner subject in the session verification, not only a valid signature | Spec: S21 | Route: writer | Commit: 745d538
- [x] T23 — Index window_started_at and make the throttle prune bounded | Spec: S19, S22 | Route: writer | Commit: c124c9b
- [x] T24 — Make the canonical base URL fail loudly outside Vercel instead of falling back to localhost | Spec: S18, S22 | Route: writer | Commit: 659d29b
- [x] T25 — Cover the login action's fail-closed paths with tests and decide whether the outage message must be indistinguishable from a wrong password | Spec: S11, S19, S22 | Route: writer | Commit: 9bc48e9 (decision in L12)
- [x] T26 — Make the prune's best-effort nature and the store's lazy resolution explicit in code, and state the prune/upsert race | Spec: S19, S22 | Route: writer | Commit: c124c9b
- [x] T27 — Normalize the base URL in one place instead of two | Spec: S18, S22 | Route: writer | Commit: 659d29b
- [x] T28 — Make sitemap ordering deterministic for byte-stable responses | Spec: S18, S22 | Route: writer | Commit: 659d29b
- [x] T29 — Record the CI credential scope in the workflow and confirm the seed's closeDb ordering on refusal | Spec: S22 | Route: writer | Commit: f95f642
- [x] T30 — Assert the security headers on a real response, not only on the pure function | Spec: S11, S22 | Route: writer | Commit: 927a0b3
- [x] T31 — Resolve one database from one place and refuse a migration whose target was never named | Spec: S9 | Route: writer | Commit: cc8c77b
- [ ] T32 — Take Preview out of the database picture: remove `DATABASE_URL` from the Preview environment and stop preview builds, so no preview can write to the live catalogue | Spec: S6, S7 | Route: human | Commit: — (variable removed and verified; the build toggle remains, see L17)
- [x] T33 — Set `SITE_URL` to the canonical host and prove it in the served `robots.txt` and `sitemap.xml` | Spec: S17, S18 | Route: writer | Commit: — (config only; evidence in L16)
- [ ] T34 — Pin the project's Node.js version to the 22 LTS line instead of 26.x | Spec: S5 | Route: human | Commit: —

## Outstanding

- Closed by the first production deployment: T6 (see L15).
- Blocked on accounts or owner data: T5 — the Neon project is provisioned and migrated, so only its preview branch strategy remains, now tracked as T32; T7 real domain, deferred by the owner who is using the `vercel.app` host for now; T9 real catalogue and photos; T13 backups and restore drill; T20 legal identity; T12 an observability vendor; T34 the Node version pin.
- Closed since: T33 (L16).
- T32 narrowed by the owner's decision (L17): no Neon branch and no preview environments at all. The variable is already gone from Preview; the preview build toggle in the Vercel dashboard is the only step left.
- T14 rewritten to a local rehearsal (L17), no longer blocked: `DATABASE_URL=<local> npm run build` exits 0 against Docker and `check:bundle` is clean, both observed. The browser half of the smoke checklist is still outstanding.
- Known and deliberately not addressed: `eslint@10` against plugins that declare a peer of `^9`. Install-time warnings only on Vercel, no effect on the build.
- Resolved by T31: the two `DATABASE_URL` resolutions from L13 are reconciled and guarded (L14). Nothing is open for it.
- Not open as tasks, recorded as follow-ups from the T31 verification: a parity test pinning `effectiveDatabaseHosts` against the driver's own host list, and the two findings R3-003 and R4-002 from the native review.
- Launch order: snapshot, then `DATABASE_URL=<direct> npm run db:migrate` for `0003`, then deploy `main`; skipping the migration breaks the admin login, which fails closed.

## Log

### L1 — user's original request (verbatim)

estructuremos los pasos necesarios para llevar a producción el sistema

### L2 — decisions (verbatim)

- "Solo WhatsApp, sin pasarela"
- "Los redacto yo y los revisás"
- "Escribir el plan como documento en odd/"

### L3 — human decision (verbatim)

Sólo fast-forward, tag después

`main` advanced `efe7a2b` → `68743c5` by fast-forward with no conflicts. No tag was created; the release-candidate tag moved to T15.

### L4 — gate evidence

On commit `63ee4f5`:

- `npm run typecheck` — exit 0.
- `npm run lint` — exit 0.
- `npm test` — exit 0: "Test Files 33 passed (33)", "Tests 296 passed (296)", against the local Docker Postgres.
- `npm run build` — exit 0.
- `npm run check:bundle` — exit 0: "scanned 34 files under .next/static; no server-only variable name found".

The earlier baseline run on `68743c5` passed 268 tests over 30 files, before the two new units added tests.

### L5 — T10 evidence and split

Security headers shipped: `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy`. No `Content-Security-Policy` ships: Next's inline bootstrap/hydration scripts and styles need `'unsafe-inline'` or a per-request nonce from a Proxy file, and `img-src`/`connect-src` would need `res.cloudinary.com` and `api.cloudinary.com`. The negative test of `check:bundle` proved it fails on a chunk containing a server-only variable name. Audit findings: cookie flags are correct in production (`secure` on when `NODE_ENV` is production, `httpOnly`, `sameSite: lax`, 30-day `maxAge`, HMAC-SHA256); the login throttle is a module-scope in-memory `Map` (5 failed attempts / 15 min) and therefore per-instance; CSRF and the dependency audit remain unverified. Consequence: T10 was split into T18 and T19.

### L6 — SITE_URL

T17 needed a canonical base URL and `src/config/site.ts` has none, so the URL is resolved from the environment with a local fallback and a hard failure in a deployment. Vercel must set it in every environment (T6) or the deployment fails by design.

### L7 — T18 evidence

The throttle moved into `login_attempts` (one row per client key, fixed window, written by a single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING count`, serialized by the row lock); expired rows are pruned on the write path so an attacker rotating `x-forwarded-for` cannot grow the table without bound; it fails closed when the store errors. Proof: two independent connections sharing one database — the second refuses after 5 failures it never saw in memory — and 12 parallel failures leave the count at 12. Migration `drizzle/0003_boring_thing.sql`, generated by `drizzle-kit`. Also recorded: the driver defect found during the work — `postgres-js` rejects a `Date` parameter in a raw template (`ERR_INVALID_ARG_TYPE`), fixed by sending ISO strings with `::timestamptz` casts, a class of bug only a real database test catches.

### L8 — T11 evidence

`/terminos`, `/privacidad` and `/arrepentimiento` exist and are linked from the footer; the seller identity lives only in `src/config/legal.ts` and every unresolved value renders as a loud `[COMPLETAR: …]` marker, never an invented identity and never an empty hole. The withdrawal channel is WhatsApp, the only channel the shop actually has. No claim of full regulatory compliance is made anywhere. Publication is blocked by six markers: razón social, CUIT, domicilio legal, email de contacto, jurisdicción and plazo de conservación (T20).

### L9 — T16 evidence

`docs/owner-runbook.md` in Spanish for the shop owner, plus a Production section in the README. Two factual errors were found and corrected before commit: the password-reset flow originally pointed at `.env.local` when production reads it from Vercel's environment variables followed by a redeploy, and the README originally claimed the build must not touch the database when in fact `next build` reads it while prerendering `/_not-found` (what must stay outside the build is the migration).

### L10 — T19 evidence

No CSRF defect found; Next.js 16.5.3 compares the request `Origin` to `Host` for server actions and fails closed on mismatch, `serverActions.allowedOrigins` is absent (the secure empty default), and all 17 admin mutations call `requireAdmin()` as their first statement before any write. Nothing trusts a client-shaped authorization or price. Dependency audit: `{"info":0,"low":0,"moderate":4,"high":0,"critical":0,"total":4}` over 567 dependencies; the four moderates are one advisory, `GHSA-67mh-4wv8-2f99` on `esbuild <=0.24.2` pulled transitively by `drizzle-kit`, a devDependency that neither the build nor the runtime reaches. npm's only offered fix is a breaking downgrade of `drizzle-kit`; the acceptable alternative is an overrides pin (T21). Residuals recorded, not defects: the session check proves a valid signature but not the owner subject (T22), and the throttle keys on the first `x-forwarded-for` hop.

### L11 — native review result

Native review lineage `review-9232ee4ebdd5d07b`, target `sha256:859e08389b35bea60e64c7af1730fe30fab099282a0ceb11cf57bcce0fc766ea`, tier `high`: 33 changed files, 3118 changed lines, correction budget 200. Outcome: approved on the first pass with no correction; the acknowledgement completed and the authority is burned under `gentle-ai.review-acknowledged/v1`. Delivery remains ordinary repository policy. Four lenses ran through the Pi host relay: `review-risk`, `review-resilience`, `review-readability`, `review-reliability`.

Fifteen advisory findings, all non-blocking and informational; in the provider's own note they are separate later work, never a reason to re-run the review on this candidate:

- R1-CI-CREDENTIALS, risk, `.github/workflows/ci.yml:19-22`, SUGGESTION → T29
- R1-THROTTLE-PRUNE-RACE, risk, `src/lib/login-throttle.ts:100-118`, WARNING → T26
- R2-001, readability, `src/lib/login-throttle.ts:71-73`, SUGGESTION → T26
- R2-002, readability, `src/lib/login-throttle.ts:96-112`, SUGGESTION → T26
- R2-003, readability, `src/lib/sitemap.ts:47-52`, SUGGESTION → T27
- R3-1, reliability, `src/db/seed.ts:232-236`, WARNING → T29
- R3-2, reliability, `src/app/actions/auth.ts:49-56`, WARNING → T25
- R3-3, reliability, `src/app/actions/auth.ts:67-70`, WARNING → T25
- R3-4, reliability, `src/lib/login-throttle.ts:104-115`, WARNING → T23
- R3-5, reliability, `src/lib/sitemap.ts:78-100`, SUGGESTION → T28
- R3-6, reliability, `src/lib/login-throttle.ts:20-32`, SUGGESTION → T26
- R3-7, reliability, `src/lib/security-headers.ts:36-46`, SUGGESTION → T30
- R4-001, resilience, `src/lib/login-throttle.ts:106-108`, WARNING → T23
- R4-002, resilience, `src/app/actions/auth.ts:61-64`, WARNING → T25
- R4-003, resilience, `src/lib/sitemap.ts:55-58`, WARNING → T24

The two that could actually bite: R4-001 — the unindexed prune on every failed login lets an attacker rotating `x-forwarded-for` slow every login toward the serverless timeout; R4-003 — `siteBaseUrl` returns `http://localhost:3000` on any deployment that is not Vercel, so `robots.txt` and `sitemap.xml` would advertise localhost.

### L12 — the Group A work units (T21, T23–T30)

The owner asked to start with the project-side backlog, so the nine writer-route tasks ran as six bounded units over disjoint surfaces, each committed alone on `feat/stage-4-admin-tables`:

| Unit | Tasks | Commit | Evidence |
| --- | --- | --- | --- |
| Throttle maintenance | T23, T26 | `c124c9b` | migration `drizzle/0004_steep_calypso.sql` adds `login_attempts_window_started_idx` (btree on `window_started_at`, confirmed in `pg_indexes`); the prune deletes at most `LOGIN_ATTEMPT_PRUNE_LIMIT = 500` expired windows per call and is wrapped so a cleanup failure can never fail the login; `db:generate` is a no-op and `db:migrate` idempotent afterwards. Differential proof of the bound: removing the `limit` made the 502-row test leave 1 row instead of 3 |
| Canonical base URL and sitemap | T24, T27, T28 | `659d29b` | the localhost fallback now exists only while `NODE_ENV` is `development` and no `VERCEL` is set; a single `normalizeBaseUrl`; `robots.ts` gained `force-dynamic` so the build cannot bake the fallback in; categories and products sorted by slug. Differential proof: the ordering test failed on reversed input and `siteBaseUrl({ NODE_ENV: "production" })` returned localhost before the fix |
| Auth fail-closed coverage | T25, plus the guard hole it reported | `9bc48e9` | `src/app/actions/auth.test.ts` (8 cases) and `src/app/admin/(panel)/layout.test.ts` (4 cases). Non-vacuity proven by bounded mutations that were reverted exactly: removing the throttle-outage `return` and the `verifyPassword` guard failed 4/8; reducing the guard to `if (!sessionSecret)` failed 3/4 and rendered panel JSX |
| Security headers on a response | T30 | `927a0b3` | the header map is asserted on a `NextResponse` produced from `next.config.ts` through the version's documented `unstable_getResponseFromNextConfig`, over a path set spanning storefront and panel. A live HTTP assertion is unavailable: Vitest does not run the App Router runtime and no E2E harness is installed. `next.config.ts` needed no change |
| CI scope and seed ordering | T29 | `f95f642` | `ci.yml` states the credentials only reach the throwaway service container; a new test runs the seed against a counting server and asserts exit 1, the exact refusal on stderr, empty stdout and zero connections. Differential proof: moving the guard after the transaction made the test fail and the counter record one connection |
| Dependency pin | T21 | `cc70bab` | `@esbuild-kit/core-utils` moves from esbuild 0.18.20 to 0.25.12 (the version drizzle-kit already requires); `npm ls esbuild --all` shows `overridden` with no `invalid` marker; `npm install` now reports `found 0 vulnerabilities` where L10 recorded 4 moderates |

Decisions taken while the work ran:

- **T25's copy question, answered by the owner: the outage message stays distinct from the wrong-password message.** S1–S22 never fixed error copy, so this was a product decision, not a spec gap. Rationale recorded: the shop has a single account, there is no username enumeration surface, and neither message grants access, so the truthful actionable message is worth more than the opacity. R3-2, R3-3 and R4-002 close as accepted on that basis. No user-facing copy changed and the tests pin only that a non-empty error is returned.
- **The prune bound of 500 is a judgment call.** The spec names no number. The unit is one window per failed login, so 500 per call bounds the statement while out-pacing the write path.
- **The sitemap orders by slug.** The spec names no key; slug is unique per database constraint and locale-independent, so it cannot drift between runs.
- **The `NODE_ENV` gate is stricter than "not Vercel".** `siteBaseUrl()` now throws for any environment other than `development` when `SITE_URL` is unset, including `test`. No route code is affected because both callers are dynamic, but a future test calling it with the default environment must set one or the other.

Verification run by the parent on the committed tree: `npm run typecheck` exit 0, `npm run lint` exit 0, `npm test` 38 files / 336 tests passed, `npm run build` exit 0 with `/robots.txt` and `/sitemap.xml` reported as dynamic routes, and `npm run check:bundle` scanned 34 files and found no server-only name.

Review-workload note: the branch is far past a reviewable slice — roughly 4,550 authored lines across 17 commits since `main`, of which this block is about 290. Delivery shape stays an owner decision (chained PRs per stage, or stages 1–4 first and this block after).

### L13 — the database URL resolves to two different databases

Found by the build gate, not by any test: `next build` on this machine read the Neon database named in the local untracked env file (`ep-restless-sky-b66pin1k-pooler…`, `neondb`) and failed prerendering `/_not-found` with `42P01 relation "settings" does not exist`, while `npm run db:migrate` had just applied `0004` to the local Docker database.

The cause is that the two paths load different env files. Next.js loads the local untracked env file; `drizzle-kit` and `node src/db/seed.ts` load only `.env`, which does not exist, so `databaseUrl()` falls back to the Compose URL. With only the local env file present, the app and the migration tooling point at different databases, and a migration can look applied while the other database never received it.

The build itself is sound: with `DATABASE_URL` pointing at a migrated database it exits 0. Two consequences are recorded rather than fixed, because reconciling them changes how migrations resolve and that is an owner decision:

- The Neon project for T5 already exists (sa-east-1, pooled URL in the local env file), but it holds no schema: no migration has ever reached it.
- Until the resolutions are reconciled, T14 and T15 cannot trust a local `db:migrate` as evidence that the target database is current.

### L14 — T31: one database, one guard, and the verification that earned it

The owner chose to secure the migration script before anything touched Neon. T31 (commit `cc8c77b`, S9) does three things: a new `src/db/load-env.ts` captures `DATABASE_URL` as the command was invoked and then loads the same files Next loads, imported only by `drizzle.config.ts`, `src/db/seed.ts` and the migration guard, so nothing reachable from `@/db` loads env files; `npm run db:migrate` refuses a non-local target unless `DATABASE_URL` was named explicitly, with no override flag; and `effectiveDatabaseHosts` in `seed-guard.ts` is the single definition of the driver's real target, used by both the migration guard and the seed guard. `src/db/index.ts` is unchanged from HEAD.

The verdict took three verification rounds, and each of the first two found a real defect in the work before it:

1. The first verifier found that the guard read only `new URL(url).hostname` while the porsager driver that drizzle-kit actually uses honours a `?host=` query override, and that the env loader had been placed inside `@/db`, which made `npm test` resolve the remote database. Both were real; the second was worse than the defect being fixed.
2. The second verifier confirmed both fixes and found a fragment bypass (`new URL().hostname` stops at `#`, the driver's parser does not) and that the seed guard still could not see `?host=`, with reachability widened by this very change because the seed now loads the env file.
3. The third verifier compared the rewritten helper against the real driver as ground truth — 1878 URLs, 324 divergences, and **zero divergences where the driver's host is a valid hostname** — so no exploitable bypass remains. The guard is looser than the driver only on inputs that cannot resolve (spaces, tabs, stray brackets, double-encoded host values). That gap is a documentation inaccuracy, not a hole: the helper is "as strict as or stricter than" the driver, not an exact mirror.

**Incident, recorded because it happened.** The first verifier's probe runner did not change directory, so its untargeted batch ran in the live workspace and its integration suites connected to the Neon host named by the local untracked env file. No `db:migrate` and no `db:seed` ran against it, and no explicit remote URL was used. Whether any row was touched is unverified and was not investigated further because investigating means connecting. The impact is bounded by evidence already in this log: the build in L13 failed with `relation "settings" does not exist`, so that database has no schema and an integration write could not have succeeded. Both later verifiers were instructed to isolate into a temp copy before anything could open a socket, and both confirmed the runner's no-cd behaviour themselves.

Follow-ups deliberately not done here, none blocking: a parity test pinning `effectiveDatabaseHosts` against the driver's own host list (the third verifier supplied one), and the two native-review findings R3-003 and R4-002. The `LayoutProps` typecheck failure seen inside the verifier's scratch copies was first recorded here as a copying artefact, because the workspace typecheck exits 0. That conclusion was wrong, and the first real CI run on GitHub rather than a scratch copy disproved it: `.next/types` existed locally from an earlier dev or build run and hid the defect, so `npm run typecheck` was broken for every fresh clone and for CI alike. Fixed by making the script self-sufficient (`next typegen && tsc --noEmit`, per `node_modules/next/dist/docs/app/api-reference/cli/next.md`, which recommends exactly that pair for CI without a build, with the helper generation documented at `config/typescript.md:104-108`). The clean-checkout proof: pre-fix exit 2 with `TS2304: Cannot find name 'LayoutProps'`, post-fix exit 0 with the types generated first.

### L15 — first production deployment: what worked, and what the verification caught

The branch went to `main` in PR #1 (merge `96d5890`) and the CI is green on all four jobs. The first real GitHub Actions run then exposed two latent defects that no local run could have shown, both of the same class — a documented command that never worked in a clean checkout:

1. `npm run typecheck` died on `LayoutProps`, which Next only generates during `next dev`, `next build` or `next typegen`. The local `.next` directory hid it. Fixed by making the script `next typegen && tsc --noEmit` (`5660db1`), proven from a copy of the committed tree that never had `.next`.
2. `npm test` failed with "the development seed must provide a buyable variant": the job applied migrations but never seeded, so the service container held an empty catalogue. Fixed with a seed step between migrations and tests (`5711c28`). Recorded as debt: those suites assert against the shared, mutable development seed, so they are not hermetic; the durable fix is to insert the fixture inside the transaction they already roll back.

Neon was then migrated with the direct URL and the Vercel build passed, which is the end-to-end proof that the schema exists and the variable points at it. Nothing touched a remote database before that point, by design.

The site did **not** serve, and the diagnosis took longer than it should have because it was inferred from the dashboard instead of read from the project. Two side findings were real but were not the cause: Deployment Protection (Vercel Authentication) was on, which would have blocked every customer, and the `lenceriapage.vercel.app` alias was not bound. Installing the Vercel CLI turned inference into reading, and the root cause was in the project settings: **Framework Preset `Other` with the output directory set to `public`**. Vercel was publishing the `public` folder as a static site and never running Next, so every route answered with the platform's `NOT_FOUND`. The proof was a prediction that held: a file that lives in `public` (`/seed/bombacha-algodon-blanca-1.svg`) returned 200 while `/` and `/icon.svg` returned 404. With the preset on Next.js and a redeploy, the site came up.

Verified on the live host: `/` returns 200; `/icon.svg`, `/robots.txt`, `/sitemap.xml`, `/admin/login` and `/carrito` all return 200; every security header is present and `Strict-Transport-Security` carries **no `preload`**, which is the signature that the response comes from this app and not from Vercel's platform.

Two defects the verification found and did not paper over:

- **`SITE_URL` resolves to `vercel.app`**, so `robots.txt` and `sitemap.xml` advertise a host that is not this site. Tracked as T33. The `sitemap.xml` listing six URLs and no products is correct: production has no catalogue yet, and entries appear as products are loaded in T9.
- **`DATABASE_URL` is set in Preview as well as Production**, so any preview writes to the live catalogue. Tracked as T32; the fix is a Neon branch for Preview, not hand-editing the variable.

Deferred by the owner: the real domain (T7), who is using the `vercel.app` host for now.

### L16 — SITE_URL was wrong in a way the dashboard did not show

The stored `SITE_URL` was reported as already pointing at `https://lenceriapage.vercel.app`, but the served `robots.txt` and `sitemap.xml` kept advertising `https://vercel.app` — including after the owner redeployed, which ruled out a stale build and pointed at the stored value itself. Both routes are `force-dynamic`, so they read the variable per request and cannot serve a value baked at build time.

Rather than keep comparing what the dashboard displayed with what the site emitted, the value was overwritten through the CLI (`vercel env add SITE_URL production --force`) and the deployment rebuilt (`vercel redeploy`, 45s). The served output then matched: `Sitemap: https://lenceriapage.vercel.app/sitemap.xml`, one host across every `<loc>`, and `/` still 200.

Worth keeping: the dashboard was not lying, it was showing a masked secret. A `Secret`-type variable renders as hidden in both the list and `vercel env pull`, so the only trustworthy check was the HTTP response. Also noted, not fixed: `SITE_URL` in Preview did not take the same overwrite and still carries its earlier value. T32 obsoletes that too.

### L17 — the owner replaced the preview branch with no previews

Verbatim: "T32, dejamos el previews para ensayo local nomas — Sin previews, ensayo local (lo que yo recomiendo hoy) Sacamos DATABASE_URL de Preview, desactivamos los builds de preview en Vercel, y T14 se hace local contra Docker: npm run build + smoke checklist contra la base local."

That changes S15 and the shape of T32. The requirement it satisfies is the same one T32 existed for — that nothing but production reaches the production database — and it satisfies it without a second database, a second branch or a second migration target to keep current. Recorded as a requirement change, so the specs it touched moved with it.

Done and verified: `DATABASE_URL` removed from the Preview target with the provider's own confirmation step, leaving `vercel env ls` showing `DATABASE_URL Production` alone where it previously read `Production, Preview`. Preview therefore cannot reach the live catalogue. Still open: turning preview builds off in the Vercel dashboard, which no CLI command covers.

One trap recorded because it would have silently defeated the local rehearsal: `npm run build` loads the untracked env file, which on this machine names the production database. A local rehearsal must override the variable explicitly, or the "local" build prerenders against production — the same hazard L13 found. The rehearsed command is `DATABASE_URL="postgres://lenceria:lenceria@localhost:5432/lenceria" npm run build`, observed exit 0 against Docker, followed by `check:bundle` scanning 34 files with no server-only name found.
