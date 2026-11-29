/**
 * Musafir Café - SQLite Database Module
 * Uses better-sqlite3 for synchronous, zero-config SQLite access.
 * Exports a ready-to-use `db` instance and schema-creation helpers.
 */

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'musafir_cafe.db');

const db = new Database(DB_PATH);

// Performance tuning
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── Schema ───────────────────────────────────────────────────────────────────

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    slug      TEXT    UNIQUE NOT NULL,   -- e.g. "coffee", "teas", "veg-bites"
    name      TEXT    NOT NULL,          -- e.g. "Coffee & Drinks"
    icon      TEXT    DEFAULT 'coffee',  -- Material Symbol icon name
    page      TEXT    NOT NULL,          -- e.g. "menu-coffee.html"
    sort_order INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    name        TEXT    NOT NULL,
    description TEXT    DEFAULT '',
    price       INTEGER NOT NULL,        -- in INR (whole rupees)
    badge       TEXT    DEFAULT '',      -- e.g. "House Hero", "Chef's Special"
    tags        TEXT    DEFAULT '',      -- comma-separated tags e.g. "veg,gluten-free"
    image_url   TEXT    DEFAULT '',      -- external URL or local /images/... path
    is_available INTEGER DEFAULT 1,     -- 1 = available, 0 = sold out
    is_featured  INTEGER DEFAULT 0,     -- 1 = show on home/featured sections
    sort_order  INTEGER DEFAULT 0,
    created_at  TEXT    DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    order_ref     TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    phone         TEXT NOT NULL,
    order_type    TEXT NOT NULL,
    address       TEXT,
    table_number  TEXT,
    notes         TEXT,
    items_json    TEXT NOT NULL,
    subtotal      INTEGER NOT NULL,
    delivery_fee  INTEGER DEFAULT 0,
    tax           INTEGER DEFAULT 0,
    discount      INTEGER DEFAULT 0,
    grand_total   INTEGER NOT NULL,
    payment_method TEXT,
    payment_utr   TEXT,
    created_at    TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reservations (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    res_ref     TEXT UNIQUE NOT NULL,
    name        TEXT NOT NULL,
    phone       TEXT NOT NULL,
    guests      INTEGER NOT NULL,
    date        TEXT NOT NULL,
    time        TEXT NOT NULL,
    seating_area TEXT,
    requests    TEXT,
    advance_fee INTEGER DEFAULT 500,
    created_at  TEXT DEFAULT (datetime('now'))
  );
`);

// ─── Prepared statements ──────────────────────────────────────────────────────

const stmts = {
  allCategories: db.prepare(`
    SELECT c.*, COUNT(mi.id) AS item_count
    FROM categories c
    LEFT JOIN menu_items mi ON mi.category_id = c.id AND mi.is_available = 1
    GROUP BY c.id
    ORDER BY c.sort_order, c.name
  `),

  categoryBySlug: db.prepare('SELECT * FROM categories WHERE slug = ?'),
  categoryById:   db.prepare('SELECT * FROM categories WHERE id = ?'),

  itemsByCategory: db.prepare(`
    SELECT mi.*, c.slug AS category_slug, c.name AS category_name
    FROM menu_items mi
    JOIN categories c ON c.id = mi.category_id
    WHERE mi.category_id = ? AND mi.is_available = 1
    ORDER BY mi.sort_order, mi.name
  `),

  itemsByCategorySlug: db.prepare(`
    SELECT mi.*, c.slug AS category_slug, c.name AS category_name
    FROM menu_items mi
    JOIN categories c ON c.id = mi.category_id
    WHERE c.slug = ? AND mi.is_available = 1
    ORDER BY mi.sort_order, mi.name
  `),

  allItems: db.prepare(`
    SELECT mi.*, c.slug AS category_slug, c.name AS category_name
    FROM menu_items mi
    JOIN categories c ON c.id = mi.category_id
    WHERE mi.is_available = 1
    ORDER BY c.sort_order, mi.sort_order, mi.name
  `),

  featuredItems: db.prepare(`
    SELECT mi.*, c.slug AS category_slug, c.name AS category_name
    FROM menu_items mi
    JOIN categories c ON c.id = mi.category_id
    WHERE mi.is_featured = 1 AND mi.is_available = 1
    ORDER BY c.sort_order, mi.sort_order
    LIMIT 16
  `),

  searchItems: db.prepare(`
    SELECT mi.*, c.slug AS category_slug, c.name AS category_name
    FROM menu_items mi
    JOIN categories c ON c.id = mi.category_id
    WHERE mi.is_available = 1
      AND (mi.name LIKE ? OR mi.description LIKE ? OR mi.tags LIKE ? OR c.name LIKE ?)
    ORDER BY mi.is_featured DESC, c.sort_order, mi.name
    LIMIT 50
  `),

  itemById: db.prepare(`
    SELECT mi.*, c.slug AS category_slug, c.name AS category_name
    FROM menu_items mi
    JOIN categories c ON c.id = mi.category_id
    WHERE mi.id = ?
  `),

  insertOrder: db.prepare(`
    INSERT INTO orders (
      order_ref, customer_name, phone, order_type, address, table_number,
      notes, items_json, subtotal, delivery_fee, tax, discount, grand_total,
      payment_method, payment_utr
    ) VALUES (
      @order_ref, @customer_name, @phone, @order_type, @address, @table_number,
      @notes, @items_json, @subtotal, @delivery_fee, @tax, @discount, @grand_total,
      @payment_method, @payment_utr
    )
  `),

  insertReservation: db.prepare(`
    INSERT INTO reservations (
      res_ref, name, phone, guests, date, time, seating_area, requests, advance_fee
    ) VALUES (
      @res_ref, @name, @phone, @guests, @date, @time, @seating_area, @requests, @advance_fee
    )
  `)
};

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  db,

  getCategories:          ()         => stmts.allCategories.all(),
  getCategoryBySlug:      (slug)     => stmts.categoryBySlug.get(slug),
  getItemsByCategory:     (catId)    => stmts.itemsByCategory.all(catId),
  getItemsByCategorySlug: (slug)     => stmts.itemsByCategorySlug.all(slug),
  getAllItems:            ()         => stmts.allItems.all(),
  getFeaturedItems:       ()         => stmts.featuredItems.all(),
  getItemById:            (id)       => stmts.itemById.get(id),
  searchItems:            (q)        => {
    const like = `%${q}%`;
    return stmts.searchItems.all(like, like, like, like);
  },

  createOrder: (orderData) => {
    return stmts.insertOrder.run(orderData);
  },

  createReservation: (resData) => {
    return stmts.insertReservation.run(resData);
  },

  // Check if DB already has data
  isEmpty: () => {
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get();
    return row.cnt === 0;
  }
};
