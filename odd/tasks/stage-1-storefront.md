# Stage 1 — Public storefront (end-to-end)

Uncommitted-work spec for the boutique lingerie store MVP: public catalog, cart, and WhatsApp
checkout that persists the order. Admin panel, order management and stats belong to Stage 2/3.
Stack decision and every provisional brand value live in `S4`/`S8` and are centralized so they
can be replaced in one place.

## Specs

- **S1** — "Vidriera pública para clientes: diseño elegante, femenino, minimalista y mobile-first."
- **S2** — "Catálogo con categorías, filtros por talle, buscador, detalle de producto con variantes (talle/color) y carrito de compras."
- **S3** — "en el MVP el checkout registrará el pedido en base de datos y abrirá WhatsApp con el detalle armado. y el pago y demas ya es gestionado por WhatsApp por el momento para tener un inicio mas rapido."
- **S4** — Provisional brand values, verbatim:
  - `Nombre provicional: "LenceriaWeb"`
  - `Icono: pendiente`
  - `Paleta: Colores blanco pastel, rosas pastel, dorado, tonos de negro y Beige`
  - `Numero de Whatsapp provicional: +543814728682`
  - `Categorias provicionales: conjuntos, corpiños, bombachas, pijamas`
  - `UI: Español Argentina - ARS formato $12.500`
- **S5** — "todo lo provicional recuerdalo como tal ya que no es el reflejo de los datos reales del cliente y las cosas como categoria luego seran editadas facilmente en el apartado a la dueña pero eso pertenece a otra etapa." The UI must carry no false claim of finality, and every provisional value must be single-sourced so it is replaced once.
- **S6** — "stock en checkout (por el momento lo delegamos a la Etapa 2, solo usemos una versión provicional super sencilla porque aun no sabemos si el pago se realizada a traves de la web o un medio externo como WhatsApp)". Stage 1 rule: availability is validated at checkout (variant active and stock > 0), and stock is **not** decremented, because payment happens outside the web.
- **S7** — "Código limpio, modular, funciones chicas y componentes reutilizables. No instales librerías innecesarias sin consultar."
- **S8** — "usaremos el stack "A"" and "Neon + Vercel (gratis y cero ops)".

## Tasks

| ID | Task | Specs | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | Scaffold Next.js + TypeScript + Tailwind, lint, run docs | S7, S8 | inline | c744490 |
| T2 | Drizzle schema, migration, provisional seed (categories, products, variants) | S4, S5, S6 | inline | e3b649d |
| T3 | Design tokens from the provisional palette + reusable base components | S1, S4 | inline | 20722e7 |
| T4 | Store layout, home, category listing with size filter | S1, S2 | inline | 3479df3 |
| T5 | Product detail: gallery, size/color variants, availability | S2, S6 | worker | a2e1d82 |
| T6 | Cart page: client state resolved server-side, quantities, subtotal | S2 | worker | a2e1d82 |
| T7 | Checkout: server-validated order write + WhatsApp deep link + tests | S3, S6 | inline | ef7b0a6 |
| T8 | Search, content pages (about, shipping), not-found | S1, S2 | inline | cee3ae6 |

## Log

### L1 — original request (verbatim)

```
Vamos a iniciar el desarrollo de una tienda web de lencería boutique. 

CONTEXTO Y OBJETIVO:
1. Vidriera pública para clientes: diseño elegante, femenino, minimalista y mobile-first. Catálogo con categorías, filtros por talle, buscador, detalle de producto con variantes (talle/color) y carrito de compras.
2. Panel de administración para la dueña: es una persona con muy poca experiencia tecnológica. La interfaz del admin debe ser extremadamente simple, intuitiva, mobile-friendly, con botones grandes, textos cotidianos, sin perder estilo y pasos guiados para: subir/editar productos con fotos, activar/pausar stock por talle, gestionar pedidos (Pendiente -> Pagado -> Entregado) y ver estadísticas básicas (más vendidos y total del mes).
3. Pagos: en el MVP el checkout registrará el pedido en base de datos y abrirá WhatsApp con el detalle armado. y el pago y demas ya es gestionado por WhatsApp por el momento para tener un inicio mas rapido.

REGLAS TÉCNICAS Y DE TRABAJO:
- Stack: Pendiente, proponeme stacks ideales para encarar este proyecto
- Código limpio, modular, funciones chicas y componentes reutilizables. No instales librerías innecesarias sin consultar.
- Presentame el plan detallado de la Etapa 1 y esperá mi aprobación antes de crear los archivos de código.
```

### L2 — decisions (verbatim)

```
Mis decisiones: 1. usaremos el stack "A" - 2. Neon + Vercel (gratis y cero ops) - 3. Lo recomendado (vidriera completa end to end) - 4.stock en checkout (por el momento lo delegamos a la Etapa 2, solo usemos una versión provicional super sencilla porque aun no sabemos si el pago se realizada a traves de la web o un medio externo como WhatsApp) - 5. Nombre provicional: "LenceriaWeb" - Icono: pendiente - Paleta: Colores blanco pastel, rosas pastel, dorado, tonos de negro y Beige - Numero de Whatsapp provicional: +543814728682 - Categorias provicionales: conjuntos, corpiños, bombachas, pijamas - UI: Español Argentina - ARS formato $12.500 -> (todo lo provicional recuerdalo como tal ya que no es el reflejo de los datos reales del cliente y las cosas como categoria luego seran editadas facilmente en el apartado a la dueña pero eso pertenece a otra etapa).
```

### L3 — evidence and decisions during implementation

- **L3-a settings table dropped.** The approved plan listed a settings table for the WhatsApp number, but Stage 1 has no consumer beyond the seed and no producer until the Stage 3 admin, so the number stays single-sourced in src/config/site.ts. The table arrives with its first real consumer.
- **L3-b stock rule made explicit.** Checkout validates isActive && stock > 0 and rejects quantity > stock; it never decrements. Enforced before any write, proven by src/lib/orders.test.ts (fake seam) and src/lib/orders.integration.test.ts (row count unchanged).
- **L3-c no configuration template file.** The harness safety policy blocked writing one, so the repo ships none: src/db/index.ts falls back to the Docker DSN and only throws when VERCEL is set without DATABASE_URL. Documented in README.
- **L3-d verification found a real bug.** next start runs with NODE_ENV=production, which made the original DATABASE_URL guard break every local production build; fixed in b284728.
- **L3-e local database.** Docker Postgres (compose.yml, db/user/password lenceria) is the documented dev database with npm run db:up / db:down. Migrations and seeds are reproducible from a clean volume.

### L4 - Stage 1 verification evidence (final tree)

- `npm run lint` exit 0, `npm run typecheck` exit 0.
- `npm test` exit 0: 7 files, 40 tests, including 3 Postgres integration tests (order stored with the server price; rejected stock writes nothing; browser-sent prices ignored).
- `npm run build` exit 0: every storefront route dynamic (fresh stock and prices), no build-time database needed.
- HTTP smoke against the production build: home 200 with 8 products, category 200 with 3, product page price 24.900 and numeric sizes, `/buscar?q=corpino` returns 4 accent-insensitive matches, /carrito /checkout 200, order page 200 with total 49.800 and the wa.me link for the provisional number, unknown order 404, unknown route 404, zero server errors.
- Not verified by HTTP (needs a browser): adding to the cart, header badge, stepper, sold-out chip states, gallery thumbnails, cart-to-checkout submit round trip.
