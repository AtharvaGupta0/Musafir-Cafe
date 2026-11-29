-- Musafir Café — Unified SQLite Schema
-- Single source of truth shared by the Website, AI Chatbot, and Admin Portal.
-- Prices are stored as integer minor currency units (paise, INR; e.g., 29500 = ₹295.00).

CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  icon        TEXT DEFAULT 'coffee',
  page        TEXT NOT NULL DEFAULT 'menu.html',
  sort_order  INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id            INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name                   TEXT NOT NULL,
  description            TEXT NOT NULL DEFAULT '',
  price_cents            INTEGER NOT NULL CHECK (price_cents >= 0),
  badge                  TEXT NOT NULL DEFAULT '',
  tags                   TEXT NOT NULL DEFAULT '',
  image_url              TEXT NOT NULL DEFAULT '',
  available              INTEGER NOT NULL DEFAULT 1,
  is_featured            INTEGER NOT NULL DEFAULT 0,
  dietary_classification TEXT NOT NULL DEFAULT 'none',
  sort_order             INTEGER NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ingredients (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS product_ingredients (
  product_id    INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS allergens (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS product_allergens (
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  allergen_id INTEGER NOT NULL REFERENCES allergens(id) ON DELETE CASCADE,
  -- verified = 1 means kitchen-verified evidence. verified = 0 means unknown / unverified.
  verified    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, allergen_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  order_ref          TEXT NOT NULL UNIQUE,
  customer_name      TEXT NOT NULL,
  phone              TEXT NOT NULL,
  order_type         TEXT NOT NULL CHECK (order_type IN ('delivery', 'pickup', 'dine-in')),
  address            TEXT NOT NULL DEFAULT '',
  table_number       TEXT NOT NULL DEFAULT '',
  notes              TEXT NOT NULL DEFAULT '',
  items_json         TEXT NOT NULL,
  subtotal_cents     INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_cents >= 0),
  tax_cents          INTEGER NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  discount_cents     INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  grand_total_cents  INTEGER NOT NULL CHECK (grand_total_cents >= 0),
  payment_method     TEXT NOT NULL DEFAULT 'upi-qr',
  payment_utr        TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'completed', 'cancelled')),
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reservations (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  res_ref           TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  phone             TEXT NOT NULL,
  guests            INTEGER NOT NULL CHECK (guests >= 1 AND guests <= 30),
  date              TEXT NOT NULL,
  time              TEXT NOT NULL,
  seating_area      TEXT NOT NULL DEFAULT '',
  requests          TEXT NOT NULL DEFAULT '',
  advance_fee_cents INTEGER NOT NULL DEFAULT 50000 CHECK (advance_fee_cents >= 0),
  status            TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'seated', 'completed', 'cancelled')),
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales_transactions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  order_id   INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transaction_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id   INTEGER NOT NULL REFERENCES sales_transactions(id) ON DELETE CASCADE,
  product_id       INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0)
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_available ON products(available);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products(is_featured);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_reservations_date ON reservations(date);
CREATE INDEX IF NOT EXISTS idx_transaction_items_product ON transaction_items(product_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_transaction ON transaction_items(transaction_id);
