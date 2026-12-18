# Stage 2 — Owner admin panel

Stage 1 shipped the public storefront end to end. Stage 2 adds the panel the owner (a person with very
little technical experience) uses to run the shop: products with photos, per-size stock, order handling,
basic stats, and editable site settings. Secrets live only in `.env.local`; no credential belongs in this
document or in any committed file.

## Specs

- **S1** — Panel scope, verbatim: "Panel de administración para la dueña: es una persona con muy poca
  experiencia tecnológica. La interfaz del admin debe ser extremadamente simple, intuitiva, mobile-friendly,
  con botones grandes, textos cotidianos, sin perder estilo y pasos guiados para: subir/editar productos con
  fotos, activar/pausar stock por talle, gestionar pedidos (Pendiente -> Pagado -> Entregado) y ver
  estadísticas básicas (más vendidos y total del mes)."
  Every admin screen is mobile-first, in Argentine Spanish, with large touch targets and plain wording.
  Category management is **not** part of this scope (S12).
- **S2** — Stock, verbatim: "Al confirmar la venta, ajuste manual en el panel" and
  "Cantidad editable + pausar/activar + aviso de stock bajo".
  The storefront still validates availability and never decrements; the panel is the only stock writer.
  The stock screen shows, per size: a numeric quantity field, an active/paused toggle, and a visual warning
  when quantity is 0 or low (threshold 2). Pausing a variant hides it from the storefront even with stock.
- **S3** — Access, verbatim: "Una sola cuenta, contraseña inicial que yo reseteo". One admin account; the
  password is a `scrypt` hash in env and is reset by running a documented command, without email or recovery.
  Sessions are signed http-only cookies; every `/admin` route except the login form requires a valid session.
- **S4** — Photos, verbatim: "subida a cloudinary (plan gratuito) -> optimicemos la fotos subidas para
  aprovechar mas este plan". Uploads go straight from the browser to Cloudinary with a signature minted by
  our server; the browser downscales before uploading.
- **S5** — Editable site data, verbatim: "Sí, todo: WhatsApp, nombre y textos": the store name, WhatsApp
  number and the institutional texts (about, shipping/returns) become editable from the panel.
- **S6** — Order states, verbatim: "Los cuatro estados, con corrección": pending, paid, delivered and
  cancelled, and a wrong transition can be corrected. An order is never deleted.
- **S7** — Stats, verbatim: "Pagados+Entregados, ranking por unidades": "total del mes" sums orders whose
  status is paid or delivered and whose creation month is the current one (America/Argentina/Buenos_Aires);
  "más vendidos" ranks products by units sold from those same orders.
- **S8** — Photo defaults approved, verbatim: "me parece bien, siempre prioricemos la optimizacion en tema
  de fotos." Concretely: up to 5 photos per product, 4:5 portrait crop, browser-side downscale to 1200px
  maximum width before upload, and delivery through `f_auto,q_auto` transformations. Optimization wins over
  fidelity whenever the two conflict.
- **S9** — Delivery timing, verbatim: "Cuando cerremos etapa 2 -> hacemos el commit -> y luego vemos el tema
  de la publicación". Nothing is committed while the stage is in progress; at closure the stage lands as
  reviewable work-unit commits on a feature branch. Publishing stays a separate, later decision.
- **S10** — Secret hygiene, verbatim: "recuerda y asegúrate de que los guarde en el archivo .env.local y que
  ese archivo esté en tu .gitignore para que el API Secret nunca se suba público a GitHub".
  Only env names may appear in code and docs: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
  `CLOUDINARY_API_SECRET`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`. `.gitignore` already ignores
  `.env*`; a check must prove `.env.local` is ignored before the first commit. Never log a secret, never
  send it to the browser, and never read the secret in client code.
- **S11** — Work rules, verbatim (carried from Stage 1): "Código limpio, modular, funciones chicas y
  componentes reutilizables. No instales librerías innecesarias sin consultar." Passwords, signatures and
  sessions are built with `node:crypto`; no auth, JWT or Cloudinary SDK dependency without asking.
- **S12** — Out of scope, decided in Stage 1: managing categories from the panel, legal data (CUIT, terms,
  privacy, age gate), the definitive shipping/returns policy, the final logo/icon, and deployment. No task
  may invent them; the storefront keeps its current provisional fallbacks.

## Tasks

Every task is delegated to a bounded writer with `Spec: odd/tasks/stage-2-admin.md, T<n>, S<...>`.
Commits are deferred to closure (S9); the Commit column stays empty until then.

| ID | Task | Specs | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | Env plumbing: `.env.local` with the Cloudinary values, a checked-in `.env.example` with names only, `.env.local` proven ignored, `settings` table (key/value) + migration, Cloudinary delivery-URL helper | S10, S5 | worker | |
| T2 | Auth: scrypt password verify, signed http-only session cookie, `/admin/login`, guard for every other admin route, `npm run admin:credentials` reset command | S3, S11 | worker | |
| T3 | Admin shell: mobile-first layout with large buttons, plain Spanish nav, and the guided home that explains the three things she can do | S1 | worker | |
| T4 | Products: list, create, edit, activate/pause, archive; variant matrix with editable quantity, pause toggle and low-stock warning | S1, S2 | worker | |
| T5 | Photos: signed direct upload to Cloudinary, browser-side 1200px/4:5 optimization, up to 5 photos, reorder and delete, store `public_id` for later deletion | S4, S8 | worker | |
| T6 | Orders: inbox with filters, detail view, state transitions pending→paid→delivered with correction and cancellation, never delete | S6 | worker | |
| T7 | Stats at `/admin/estadisticas`: total del mes (paid+delivered, current month) and best sellers by units; adds its nav entry and repoints the home card | S7 | worker | |
| T8 | Site settings editor (name, WhatsApp, texts) and storefront reads them with the current provisional values as fallback | S5 | worker | |
| T8b | Whole-storefront settings: every WhatsApp link (home call to action, product page, cart/checkout deep link, order page) and the shop name come from settings, not from the code default | S5 | worker | |
| T9 | Verification: lint, typecheck, tests, build, and an HTTP smoke of the admin flows against a production build | S1-S11 | verifier | |

Dependency order: T1 first; then T2; then T3; then T4, T6 and T8; then T5, T7 and T8b; T9 last.

Panel routes: `/admin/productos` (T4, T5), `/admin/pedidos` (T6), `/admin/estadisticas` (T7) and
`/admin/ajustes` (T8). T3 left the stats card pointing at `/admin/ajustes` because its route list was
frozen before this decision; T7 repoints it to `/admin/estadisticas`.

## Log

### L1 — origin request (verbatim, Stage 1 log item 2)

```
2. Panel de administración para la dueña: es una persona con muy poca experiencia tecnológica. La interfaz del admin debe ser extremadamente simple, intuitiva, mobile-friendly, con botones grandes, textos cotidianos, sin perder estilo y pasos guiados para: subir/editar productos con fotos, activar/pausar stock por talle, gestionar pedidos (Pendiente -> Pagado -> Entregado) y ver estadísticas básicas (más vendidos y total del mes).
```

### L2 — the questions and answers that froze this stage (verbatim)

```
realiza todas las preguntas petinentes que tenemos pendientes antes de continuar con la Etapa 2
```

```
revisa nuestro ODD para ver si encuentras que tenemos pendiente para la etapa 2, en caso de no haberlo vuelve a preguntarme
```

Answers given:

```
1. La spec de la dueña no menciona editar los datos del sitio... — Sí, todo: WhatsApp, nombre y textos
2. La spec dice “gestionar pedidos (Pendiente -> Pagado -> Entregado)”. ¿Cómo cerramos la lista de estados? — Los cuatro estados, con corrección
3. “Total del mes” y “más vendidos”: ¿qué pedidos y qué unidad cuentan? — Pagados+Entregados, ranking por unidades
4. La spec dice “activar/pausar stock por talle”; vos elegiste descuento manual. ¿Qué necesita realmente el panel de stock? — Cantidad editable + pausar/activar + aviso de stock bajo
```

Earlier structured answers:

```
2. ¿En qué momento se descuenta el stock? — Al confirmar la venta, ajuste manual en el panel
3. ¿Cómo se entra al panel de administración? — Una sola cuenta, contraseña inicial que yo reseteo
4. ¿Cómo carga la dueña las fotos de los productos? — subida a cloudinary (plan gratuito) -> optimicemos la fotos subidas para aprovechar mas este plan
```

```
1. name de la key: LenceriaPage - Api key:[redacted] - Api Secret:[redacted] - Cloudname:[redacted] -> (recuerda y asegúrate de que los guarde en el archivo .env.local y que ese archivo esté en tu .gitignore para que el API Secret nunca se suba público a GitHub)

2. Cuando cerremos etapa 2 -> hacemos el commit -> y luego vemos el tema de la publicación

propuesta de fotos: me parece bien, siempre prioricemos la optimizacion en tema de fotos.
```

The credential values are deliberately redacted here: they exist only in `.env.local` (S10).

### L3 — decisions taken while writing this spec

- **L3-a no new dependency.** Password hashing uses `node:crypto` `scrypt`, the session cookie a signed HMAC
  payload, and Cloudinary the signed-upload REST endpoint with `fetch`. All three are small, testable and
  keep S11 intact; a library is proposed to the owner only if one of them proves insufficient.
- **L3-b signatures are minted server-side.** The browser never sees the API secret: it asks our route for a
  timestamp+signature, uploads the already-downscaled file, and sends back `public_id`/`version` for us to
  store. Deleting a photo deletes it in Cloudinary too, best effort.
- **L3-c `product_images` gains `public_id`.** The current table stores `url`, `alt` and `position` only;
  Cloudinary lifecycle needs the identifier the account can address.
- **L3-d settings are a key/value table, seeded with the provisional values.** The storefront reads the table
  and falls back to `src/config/site.ts`, so the site never breaks while the row is missing.
- **L3-e stock stays a manual number.** Because the storefront never decrements (Stage 1 S6), "stock 0" is a
  statement the owner makes, not a computed fact; the panel therefore never derives it from orders.
- **L3-f no order deletion.** Cancelled stays a status (S6); the panel offers no delete action, so a customer
  history can never be lost by accident.
- **L3-h settings must reach every surface.** T8 reads settings in the header, footer and the two content
  pages, but the home call to action, the product page, the checkout deep link and the public order page
  still build `wa.me` links from `src/config/site.ts`. An owner who changes the number would get a
  half-updated site, so T8b closes that gap before verification. This is a shared-code change others
  already consume, so its Risk line names high-risk item 3.
- **L3-g local database.** Docker Postgres via `compose.yml` remains the dev database; the panel is built and
  tested against it, and every migration must apply to a clean volume.

### L4 — Stage 2 verification evidence (final tree)

- `npm test` exit 0: 20 files, 194 tests, none skipped (the Postgres integration files ran against the
  Docker database).
- `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run build` exit 0 — and the build succeeds with no
  `CLOUDINARY_*` variable set, so a credential is never needed to build.
- Route table: `○ /admin/login` static; every other route dynamic (`ƒ`), the whole storefront included.
- HTTP smoke against the production build (`next start`, port 3123): storefront routes 200 (`/`,
  `/buscar?q=corpino`, `/categoria/*`, `/producto/*`, `/carrito`, `/checkout`, `/quienes-somos`,
  `/envios-y-cambios`); `/admin`, `/admin/productos`, `/admin/pedidos`, `/admin/estadisticas` and
  `/admin/ajustes` return 307 to `/admin/login` without a session and 200 with a correctly signed cookie;
  a tampered cookie still returns 307; `/admin/login` returns 200. `/admin/pedidos/<code>` was not exercised
  because the local database held no order row at smoke time.
- The independent verifier found A1 (the panel header read the static config, so a renamed shop kept the old
  name), B2 (the README claimed an `.env.example` this repository does not ship) and A2 (no explicit
  assertion that a sale leaves stock untouched). All three are fixed and their focused tests are green.
- Not verifiable in this environment: the real Cloudinary round trip (upload acceptance, destroy, delivered
  URL) because `.env.local` is denied to every agent, and the browser canvas downscale path, which has no
  automated coverage. The shipping and returns copy still promises only WhatsApp coordination.

### L5 — commits on `feat/stage-2-admin`

Twelve work-unit commits, then this log entry: `a004d47` settings store, `06a64f5` spec, `2f83cd5` auth,
`194819b` panel shell, `f282ea6` guided home, `95a0762` photos, `82b8342` products, `4dd5c18` orders,
`fcbb286` stats, `dfa5bfe` settings editor, `36ca488` storefront WhatsApp, `6270ef9` agent rules file.
The ~400-line slice guidance was exceeded by the database (1114), photos (1478), products (2041), orders
(1130) and stats (883) units: each is one page plus its validated store and tests, so the boundaries follow
units of behaviour rather than line counts. Nothing was pushed; publication stays a human decision (S9).

### L6 — handoff state (Stage 2 closed, native review blocked)

Stage 2 is implemented, verified and committed on `feat/stage-2-admin` (14 commits on top of
`feat/stage-1-storefront`, working tree clean, nothing pushed). What stays open, in order:

1. **`.env.local` does not exist.** The harness denies every agent access to `.env*` paths, so the owner
   creates it: the three Cloudinary values plus the two panel values printed by `npm run admin:credentials`.
   Until then the real Cloudinary round trip (upload acceptance, destroy, delivered URL) and the browser
   canvas downscale path are unverified, and `buildImageUrl`/the signature helper throw at runtime.
2. **The native review cannot start.** It stopped twice on this stage: first `lens_context_budget_exceeded`
   for the whole-stage candidate (8.146 lines), then a Pi host relay configuration failure —
   `no model is configured for review-risk` (routing source: frozen session profile). Lineage
   `review-9eaa7bd84db12d7b` is open with no mutation; the narrowed candidate is the auth commit
   `2f83cd5` alone (8 paths, baseRef `06a64f56ed6fb66a91312c25f0a931aafce21e72`). To resume: assign models to
   `review-risk` and `review-resilience` (probably effective only in a fresh session, because the profile is
   frozen), check out `2f83cd5`, then follow a fresh STATUS for that lineage. The photos commit `95a0762`
   gets the same treatment afterwards (parent `82b8342`).
3. **Publication is a human decision.** Push, pull request and the Neon + Vercel deployment were deferred
   (S9). `feat/stage-2-admin` branches off `feat/stage-1-storefront`, which is still unmerged, so publishing
   needs both stages sequenced.
4. **Deferred product questions** stay in the Stage 1 registry: category management, legal data, the
   definitive shipping and returns policy, and the final logo.

Operational notes for whoever picks this up: never delete the session `TMPDIR` root even when cleaning
verifier scratch (it broke subagent launching with `ENOENT: mkdtemp` until recreated), and parallel writers
whose surfaces both live under `src/app` are rejected by the harness — panel work runs sequentially.

### L7 — env wiring verified; Cloudinary upload blocked on the key role

- With `.env.local` present (owner-created; every agent path to `.env*` stays denied) the Stage 2 environment was verified without reading any secret value.
- Variables present by name: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`.
- Cloudinary credentials are valid: Admin API `resources/image` and `/ping` return 200 for cloud `dy0wtiovp`. A signed direct upload still fails `403 [prodenv:...] missing permissions (actions=["create"])`, with and without `folder`, so the API key carries a role without upload permission: Cloudinary's Roles and Permissions require the **Master Admin** role for that key. Owner action pending, so the real upload → delivered URL → signed destroy round trip stays unverified, as does the browser canvas downscale.
- Panel auth wiring verified: `ADMIN_PASSWORD_HASH` is a complete scrypt hash (6 fields), `ADMIN_SESSION_SECRET` is present, a token minted by `createSessionToken` is accepted by `verifySession` and a tampered token is rejected.
- Production build exit 0 with the same route table as L4. HTTP smoke on a fresh `next start` (port 3125): storefront and `/admin/login` return 200; `/admin`, `/admin/productos`, `/admin/pedidos`, `/admin/estadisticas` and `/admin/ajustes` return 307 without a cookie, 200 with a correctly signed cookie, and 307 with a tampered one.
- The first smoke attempt reported 307 everywhere because a stale `next start` from the previous session still held port 3123 (`EADDRINUSE`) and answered the requests; that process was killed and the smoke repeated clean.
- The real login POST (a server action, not addressable over raw HTTP) is left to the owner in a browser against `npm run dev`.
- Owner decisions recorded here: the native review of `2f83cd5` (auth) and `95a0762` (photos) is **postponed, not dropped** (still blocked on models configured for `review-risk`/`review-resilience`, and still pending); publication (push, PR, Neon + Vercel) is the **last** topic, handled only after every development stage closes; commit `7064422` records the owner's `.gitignore` addition of `.env.local*`.
