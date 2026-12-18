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
