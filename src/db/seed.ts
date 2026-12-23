/**
 * Development seed for the storefront (Stage 1).
 *
 * Every product, category and price below is provisional placeholder content, not
 * the real client catalog (S4/S5). The real catalog arrives through the admin panel
 * in Stage 2, which replaces this file's job entirely.
 *
 * Run with `npm run db:seed`. It resets the catalog tables; existing orders keep
 * their own snapshot of what was bought.
 *
 * Relative imports carry explicit `.ts` extensions so plain `node` can run this
 * file without a transpiler.
 */
// First import: loads the `.env*` files this CLI entry point reads. `@/db` itself
// never loads them, so the app and the test suites keep resolving what Next
// resolved.
import "./load-env.ts";
import { closeDb, getDb } from "./index.ts";
import { categories, categorySlugs, productImages, products, variants } from "./schema.ts";
import { ProductionSeedRefusedError, assertSeedAllowed } from "./seed-guard.ts";

type SeedProduct = {
  slug: string;
  name: string;
  description: string;
  category: string;
  priceCents: number;
  sizes: string[];
  colors: string[];
  /** Combos sold out: `"<size>:<color>"`. */
  soldOut?: string[];
  /** Combos paused (not offered right now): `"<size>:<color>"`. */
  paused?: string[];
};

const SEED_CATEGORIES = [
  { slug: "conjuntos", name: "Conjuntos", position: 1 },
  { slug: "corpinos", name: "Corpiños", position: 2 },
  { slug: "bombachas", name: "Bombachas", position: 3 },
  { slug: "pijamas", name: "Pijamas", position: 4 },
];

const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: "conjunto-encaje-rosa",
    name: "Conjunto de encaje Rosa",
    description:
      "Conjunto de encaje elástico con corpiño sin aro y bombacha vedetina. Suave al tacto, ideal para todos los días.",
    category: "conjuntos",
    priceCents: 2_490_000,
    sizes: ["S", "M", "L"],
    colors: ["Rosa", "Negro"],
    soldOut: ["M:Rosa"],
  },
  {
    slug: "conjunto-saten-blanco",
    name: "Conjunto de satén Blanco",
    description:
      "Satén liviano con detalles de encaje en los bordes. Corpiño con aro y bombacha colaless.",
    category: "conjuntos",
    priceCents: 2_750_000,
    sizes: ["XS", "S", "M", "L"],
    colors: ["Blanco", "Beige"],
  },
  {
    slug: "conjunto-romantico-beige",
    name: "Conjunto romántico Beige",
    description:
      "Conjunto de microfibra con encaje francés y tiras regulables. Comodidad todo el día.",
    category: "conjuntos",
    priceCents: 2_240_000,
    sizes: ["S", "M", "L", "XL"],
    colors: ["Beige"],
    paused: ["XL:Beige"],
  },
  {
    slug: "corpino-encaje-negro",
    name: "Corpiño de encaje Negro",
    description:
      "Corpiño con aro, copa armada y espalda de encaje. Ajuste firme y prolijo.",
    category: "corpinos",
    priceCents: 1_290_000,
    sizes: ["85", "90", "95", "100"],
    colors: ["Negro"],
    soldOut: ["100:Negro"],
  },
  {
    slug: "corpino-sin-aro-rosa",
    name: "Corpiño sin aro Rosa",
    description:
      "Corpiño sin aro de algodón y elastano, con copa suave. Pensado para el uso diario.",
    category: "corpinos",
    priceCents: 1_150_000,
    sizes: ["85", "90", "95"],
    colors: ["Rosa", "Blanco"],
  },
  {
    slug: "bombacha-vedetina-negra",
    name: "Bombacha vedetina Negra",
    description: "Vedetina de encaje con tiro alto y elástico ancho. No se marca.",
    category: "bombachas",
    priceCents: 690_000,
    sizes: ["S", "M", "L", "XL"],
    colors: ["Negro"],
  },
  {
    slug: "bombacha-algodon-blanca",
    name: "Bombacha de algodón Blanca",
    description: "Algodón peinado, tiro alto y pierna cubierta. La más cómoda del día.",
    category: "bombachas",
    priceCents: 540_000,
    sizes: ["S", "M", "L"],
    colors: ["Blanco", "Beige", "Rosa"],
    soldOut: ["L:Rosa"],
  },
  {
    slug: "bombacha-encaje-rosa",
    name: "Bombacha de encaje Rosa",
    description: "Encaje suave con detalle dorado en la cintura. Combina con el conjunto de encaje.",
    category: "bombachas",
    priceCents: 720_000,
    sizes: ["S", "M", "L"],
    colors: ["Rosa"],
  },
  {
    slug: "pijama-saten-beige",
    name: "Pijama de satén Beige",
    description:
      "Conjunto de pijama de satén: camisa con botones y pantalón largo. Caída suave.",
    category: "pijamas",
    priceCents: 3_290_000,
    sizes: ["S", "M", "L"],
    colors: ["Beige"],
  },
  {
    slug: "pijama-algodon-rosa",
    name: "Pijama de algodón Rosa",
    description:
      "Pijama de algodón liviano con short y musculosa. Perfecto para el verano.",
    category: "pijamas",
    priceCents: 2_840_000,
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Rosa", "Blanco"],
    soldOut: ["XS:Rosa"],
  },
];

const DEFAULT_STOCK = 3;

function comboKey(size: string, color: string): string {
  return `${size}:${color}`;
}

function imagesFor(product: SeedProduct) {
  return [
    { url: `/seed/${product.slug}-1.svg`, alt: `${product.name} — frente`, position: 0 },
    { url: `/seed/${product.slug}-2.svg`, alt: `${product.name} — detalle`, position: 1 },
  ];
}

function variantsFor(product: SeedProduct) {
  const soldOut = new Set(product.soldOut ?? []);
  const paused = new Set(product.paused ?? []);

  return product.sizes.flatMap((size) =>
    product.colors.map((color) => {
      const key = comboKey(size, color);
      return {
        size,
        color,
        stock: soldOut.has(key) ? 0 : DEFAULT_STOCK,
        isActive: !paused.has(key),
      };
    }),
  );
}

async function seed(): Promise<void> {
  // Refuse before opening a connection or touching any row: this seed resets
  // the catalog tables and the real catalog only exists in production.
  assertSeedAllowed();

  const db = getDb();

  await db.transaction(async (tx) => {
    await tx.delete(variants);
    await tx.delete(productImages);
    await tx.delete(products);
    // Prior slugs reference the categories; clear them before the categories
    // themselves so the reset stays a plain delete cascade order.
    await tx.delete(categorySlugs);
    await tx.delete(categories);

    const insertedCategories = await tx
      .insert(categories)
      .values(SEED_CATEGORIES)
      .returning({ id: categories.id, slug: categories.slug });

    const categoryIdBySlug = new Map(insertedCategories.map((row) => [row.slug, row.id]));

    for (const product of SEED_PRODUCTS) {
      const categoryId = categoryIdBySlug.get(product.category);
      if (!categoryId) {
        throw new Error(`Seed product ${product.slug} points at unknown category ${product.category}`);
      }

      const [inserted] = await tx
        .insert(products)
        .values({
          slug: product.slug,
          name: product.name,
          description: product.description,
          categoryId,
          priceCents: product.priceCents,
          status: "active",
        })
        .returning({ id: products.id });

      await tx
        .insert(productImages)
        .values(imagesFor(product).map((image) => ({ ...image, productId: inserted.id })));

      await tx
        .insert(variants)
        .values(variantsFor(product).map((variant) => ({ ...variant, productId: inserted.id })));
    }
  });

  console.log(
    `Seed listo: ${SEED_CATEGORIES.length} categorías, ${SEED_PRODUCTS.length} productos.`,
  );
}

seed()
  .catch((error: unknown) => {
    if (error instanceof ProductionSeedRefusedError) {
      console.error(error.message);
    } else {
      console.error("Falló el seed:", error);
    }
    process.exitCode = 1;
  })
  .finally(closeDb);
