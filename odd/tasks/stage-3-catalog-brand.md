# Stage 3 — Category management and final brand assets

Stage 2 shipped the owner admin panel end to end. Stage 3 first closes the verification debt Stage 2 left
open (S5), then adds archive-only category management with public slug redirects (S1, S2) and the
provisional brand assets: a placeholder icon plus metadata fed by the editable shop name (S4). Secrets stay
only in `.env.local`; no credential belongs in this document or in any committed file. The branch is created
when the first task starts, off the current `feat/stage-2-admin`.

## Specs

- **S1** — Categories are archived, never deleted. Verbatim (owner choice, 2026-12-18): "Archivar, nunca
  borrar". The `categories` table gets a visibility/archive flag; the panel hides a category instead of
  removing it; `products.category_id` stays a NOT NULL foreign key and existing products keep their category;
  nothing destroys rows.
- **S2** — Renaming a category redirects its old public URL. Verbatim (owner choice, 2026-12-18):
  "Redirigir la URL vieja", described in the offer as "El slug viejo redirige 301 al nuevo para no romper
  links compartidos". Renaming a category makes `/categoria/<old-slug>` answer a 301 to
  `/categoria/<new-slug>`, which requires storing prior slugs (alias or history rows); a slug that was never
  used keeps 404.
- **S3** — Browser verification is manual, with no new dependency. Verbatim (owner choice, 2026-12-18):
  "Manual, sin dependencias nuevas". The cart, the canvas downscale and the real login are verified by the
  owner in a browser against the checklist written into this document; no Playwright, no new package (keeps
  Stage 2's S11 constraint).
- **S4** — The brand stays provisional; this stage adds only a placeholder icon and editable metadata.
  Verbatim (owner choice, 2026-12-18) for the logo question: "Seguir con el provisorio". No logo design and
  no rebrand; the stage ships `src/app/icon.*` (and the apple icon) derived only from the palette already in
  `src/app/globals.css`, a label/monogram placeholder rather than an invented logo, plus root metadata that
  reads the editable shop name from settings instead of the static `site.name` (`src/app/layout.tsx` today).
- **S5** — The verification debt is closed before any Stage 3 code. Verbatim (owner choice, 2026-12-18):
  "Primero cerrar la deuda pendiente". The four open verification gaps listed in `odd/tasks/stage-2-admin.md`
  L7/L4 are closed first — the real Cloudinary upload round trip, the browser canvas downscale,
  `/admin/pedidos/[code]` (never smoke-tested because the database held no order), and the cart interaction
  flows — with the manual checklist of S3 covering the browser ones.
- **S6** — Out of scope for Stage 3. Verbatim (owner answer): "Todavía no, lo dejamos" for legal/company
  data. Legal pages (`/terminos`, `/privacidad`, CUIT/company data, age gate) and a structured definitive
  shipping/returns model stay out. The deferred Stage 1 registry items (legal data, definitive shipping and
  returns policy, final logo) remain deferred, and publication (push, PR, Neon + Vercel deploy) is the last
  topic after every development stage closes (owner decision recorded in `odd/tasks/stage-2-admin.md` L7).

## Tasks

Every task is delegated to a bounded writer with `Spec: odd/tasks/stage-3-catalog-brand.md, T<n>, S<...>`.
Commits are deferred to closure (Stage 2 S9); the Commit column stays empty until then.

| ID | Task | Specs | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | Verification debt closure: Cloudinary signed upload → delivered URL → signed destroy against the owner's real `.env.local`; `/admin/pedidos/[code]` smoke with a real order; manual browser checklist written in this document and executed by the owner (cart add/stepper/badge, photo downscale, panel login). The Cloudinary half stays blocked until the API key carries the Master Admin role (see `odd/tasks/stage-2-admin.md` L7). | S5, S3 | worker | |
| T2 | Placeholder icon + editable metadata: `src/app/icon.*`, apple icon, header/footer consistency, `generateMetadata` reading the shop name from settings, and a test asserting the metadata source. There is no `src/app/icon.*`, favicon or opengraph image today, so the file is new; the metadata reads the existing `site.name` value through `SETTINGS_KEYS`, whose merge contract is consumed by the settings tests, so any new key would touch that contract (`src/lib/settings.ts` today holds name/whatsapp/about/shipping). | S4 | worker | |
| T3 | Categories data model: `categories` table with archive flag and prior-slug history, migration, seed compatibility (the four seeded categories conjuntos, corpiños, bombachas, pijamas in `src/db/seed.ts`), store functions. | S1, S2 | worker | |
| T4 | Category admin panel: `/admin/categorias` list, create, rename, archive/unarchive, reorder, with server actions following the existing panel conventions. The panel only selects the seeded categories today (`src/components/admin/ProductForm.tsx`); this task turns that read-only select into managed data. | S1, S2 | worker | |
| T5 | Storefront category behaviour: archived categories disappear from nav, home and search; `/categoria/<old-slug>` answers a 301 to the current slug; an archived category page does not list products. | S1, S2 | worker | |
| T6 | Stage 3 verification: lint, typecheck, tests, build and an HTTP smoke of the new routes. | S1-S5 | verifier | |

Manual browser checklist (S3, written here and executed by the owner against `npm run dev`): cart
add/stepper/badge, photo downscale before upload, and panel login. These three browser flows have no
automated coverage.

## Log

### L1 — the answers that froze this stage (verbatim, 2026-12-18)

Stage 3 scope question: "Categorías" and "Marca: logo/ícono + metadatos" (only those two).

```
Verification timing: "Primero cerrar la deuda pendiente"
Logo: "Seguir con el provisorio"
Legal/company data: "Todavía no, lo dejamos"
Browser coverage: "Manual, sin dependencias nuevas"
Removing a category: "Archivar, nunca borrar"
Renaming a category (old slug): "Redirigir la URL vieja"
```

The scope decision was taken from a documented mapping of `odd/tasks/stage-1-storefront.md` and
`odd/tasks/stage-2-admin.md` plus the code surfaces, with no invented requirement.

### L2 — the order-detail gap is closed (first debt item)

- `/admin/pedidos/[code]` had never been smoke-tested because the database held no order (Stage 2 L4). It
  is now proven: a temporary order `LB-SMOKE1` (one item, status `pending`, total 1250000) was inserted into
  the local Docker Postgres, and against `npm run dev` the route returned **200** with a correctly signed
  session cookie, **307** without it, the public `/pedido/LB-SMOKE1` returned **200**, and the rendered HTML
  contained the customer name, the product name and the `Pendiente` status.
- The temporary order was then deleted, so the development database holds no order again
  (`select count(*) from orders` returned 0). No source file changed and no production data was touched.
- Remaining debt after this entry: the real Cloudinary upload → delivered URL → signed destroy round trip
  (blocked until the API key carries the Master Admin role, see `odd/tasks/stage-2-admin.md` L7), the browser
  canvas downscale and the cart interaction flows (both covered by the manual checklist in this document, S3).

### L3 — the Cloudinary round trip is proven (second debt item)

- The owner set the Cloudinary API key to the Master Admin role, which cleared the `403 missing permissions
  (actions=["create"])` block recorded in `odd/tasks/stage-2-admin.md` L7.
- The full round trip was exercised against the owner's real `.env.local` from a child process (`tsx
  --env-file`), printing only pass/fail and public ids: signature minted (`cloud=dy0wtiovp`, `folder=productos`,
  40-char signature); signed direct upload `200` with `public_id` under `productos/`; the delivered URL built
  by `buildImageUrl` (`f_auto,q_auto,w_1200,c_limit`) answered `200` with `image/png`; the signed destroy was
  accepted (`{"result":"ok"}`); and the Cloudinary Admin API then listed the public id as absent
  (`resources: []`).
- One honest caveat, documented so nobody reads it as a bug: after a destroy, the untransformed delivery URL
  may still be served for a while from Cloudinary's CDN cache (one of the two smoke assets still answered
  `200` while the Admin API already proved it deleted, and the transformed URL answered `404`). The panel's
  best-effort destroy is unaffected; forcing CDN invalidation is not part of this project.
- Both smoke assets were destroyed, so the account holds no leftover test image.
- Remaining debt after this entry: the browser canvas downscale and the cart interaction flows, both covered
  by the manual checklist in this document (S3) and neither requiring a dependency.
