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
| T1 | Scaffold Next.js + TypeScript + Tailwind, lint/format, env example, run docs | S7, S8 | inline | pending |
| T2 | Drizzle schema, migration, provisional seed (categories, products, variants, settings) | S4, S5, S6 | inline | pending |
| T3 | Design tokens from the provisional palette + reusable base components | S1, S4 | inline | pending |
| T4 | Store layout, home, category listing with size filter | S1, S2 | inline | pending |
| T5 | Product detail: gallery, size/color variants, availability | S2, S6 | inline | pending |
| T6 | Cart: persisted client state, quantities, subtotal | S2 | inline | pending |
| T7 | Checkout: server-validated order write + WhatsApp deep link + tests | S3, S6 | inline | pending |
| T8 | Search, content pages, mobile polish, verification | S1, S2 | inline | pending |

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
