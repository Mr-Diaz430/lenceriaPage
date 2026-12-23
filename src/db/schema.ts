import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";

/** A product is only visible in the storefront while `active`. */
export const productStatus = pgEnum("product_status", ["draft", "active", "archived"]);

/** The order lifecycle the owner follows by hand: pending -> paid -> delivered. */
export const orderStatus = pgEnum("order_status", [
  "pending",
  "paid",
  "delivered",
  "cancelled",
]);

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  position: integer("position").notNull().default(0),
  /**
   * S1: a category is archived, never deleted. `null` while visible; the
   * timestamp records when it was hidden so the panel can show it. Products keep
   * their `category_id` and the row keeps existing.
   */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

/**
 * S2: every slug a category has ever had stays resolvable. The current slug lives
 * in `categories.slug`; each slug replaced by a rename is kept here so
 * `/categoria/<old-slug>` can answer 301 to the current one. The unique
 * constraint keeps one history row per slug, and the store refuses a slug already
 * claimed by any current or historical row, so a 301 never has to guess.
 */
export const categorySlugs = pgTable(
  "category_slugs",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 64 }).notNull().unique(),
  },
  (table) => [index("category_slugs_category_idx").on(table.categoryId)],
);

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 96 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description").notNull().default(""),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    /** Prices are integers in cents: money never touches a float. */
    priceCents: integer("price_cents").notNull(),
    status: productStatus("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("products_status_idx").on(table.status),
    index("products_category_idx").on(table.categoryId),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    /** Cloudinary identifier (`public_id`) so a photo can be deleted or re-optimized. */
    publicId: varchar("public_id", { length: 200 }),
    alt: varchar("alt", { length: 160 }).notNull().default(""),
    position: integer("position").notNull().default(0),
  },
  (table) => [index("product_images_product_idx").on(table.productId)],
);

/**
 * Editable site data as key/value rows (L3-d). The storefront reads them and
 * falls back to `src/config/site.ts` whenever a row is still missing, so the
 * site never breaks while the owner has not edited a value yet.
 */
export const settings = pgTable("settings", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One buyable unit: a size plus an optional color. `color` is null when the
 * product comes in a single colorway.
 */
export const variants = pgTable(
  "variants",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    size: varchar("size", { length: 16 }).notNull(),
    color: varchar("color", { length: 40 }),
    stock: integer("stock").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    index("variants_product_idx").on(table.productId),
    // A product cannot repeat the same size+color, and a null color counts as a
    // value here: nulls not distinct keeps "single colorway" unique too.
    unique("variants_product_size_color_key")
      .on(table.productId, table.size, table.color)
      .nullsNotDistinct(),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    /** Human-facing reference shared over WhatsApp, e.g. `LB-7QK4M2`. */
    code: varchar("code", { length: 12 }).notNull().unique(),
    customerName: varchar("customer_name", { length: 120 }).notNull(),
    customerPhone: varchar("customer_phone", { length: 32 }).notNull(),
    notes: text("notes").notNull().default(""),
    totalCents: integer("total_cents").notNull(),
    status: orderStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("orders_status_created_idx").on(table.status, table.createdAt)],
);

/**
 * A snapshot of what was bought: name, size, color and price are copied so an
 * order keeps its history after the owner edits or archives the product.
 */
export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: integer("variant_id").references(() => variants.id, {
      onDelete: "set null",
    }),
    productSlug: varchar("product_slug", { length: 96 }).notNull(),
    productName: varchar("product_name", { length: 120 }).notNull(),
    size: varchar("size", { length: 16 }).notNull(),
    color: varchar("color", { length: 40 }),
    unitPriceCents: integer("unit_price_cents").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (table) => [index("order_items_order_idx").on(table.orderId)],
);

/**
 * S19: the failed-login budget shared by every serverless instance. One row per
 * client key stores a fixed window: `count` failures since `window_started_at`.
 * The throttle upserts this row (`ON CONFLICT ... DO UPDATE`) so overlapping
 * failures cannot lose a count, and the table stays at one row per key.
 */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    key: varchar("key", { length: 64 }).primaryKey(),
    count: integer("count").notNull().default(0),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // T23: the throttle reads by `key` (primary key) and prunes by this column, so
  // the index keeps both off a sequential scan as the attacker-controlled key
  // space grows.
  (table) => [index("login_attempts_window_started_idx").on(table.windowStartedAt)],
);

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
  slugs: many(categorySlugs),
}));

export const categorySlugsRelations = relations(categorySlugs, ({ one }) => ({
  category: one(categories, {
    fields: [categorySlugs.categoryId],
    references: [categories.id],
  }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  images: many(productImages),
  variants: many(variants),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const variantsRelations = relations(variants, ({ one }) => ({
  product: one(products, {
    fields: [variants.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));

export type Category = typeof categories.$inferSelect;
export type CategorySlug = typeof categorySlugs.$inferSelect;
export type Product = typeof products.$inferSelect;
export type ProductImage = typeof productImages.$inferSelect;
export type Setting = typeof settings.$inferSelect;
export type Variant = typeof variants.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type LoginAttempt = typeof loginAttempts.$inferSelect;
