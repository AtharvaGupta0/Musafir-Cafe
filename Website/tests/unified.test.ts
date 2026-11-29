import { describe, it, expect, beforeEach } from "vitest";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createUnifiedApp } from "../src/server/app";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");

function createTestDb(): DatabaseSyncType {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  const schema = readFileSync(resolve(__dirname, "../db/schema.sql"), "utf8");
  db.exec(schema);

  db.prepare(
    "INSERT INTO categories (slug, name, description, icon, page, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
  ).run("coffee", "Coffee & Drinks", "Espresso and brews", "coffee", "menu-coffee.html", 1);

  db.prepare(
    `INSERT INTO products (category_id, name, description, price_cents, badge, tags, image_url, available, is_featured, dietary_classification, sort_order)
     VALUES (1, 'Atelier Signature Cortado', 'Double ristretto, oat milk', 29500, 'House Hero', 'coffee,oat-milk', '', 1, 1, 'dairy_free', 1)`
  ).run();

  return db;
}

function extractCookies(res: Response): Record<string, string> {
  const cookies: Record<string, string> = {};
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const line of raw) {
    const [pair] = line.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) {
      cookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return cookies;
}

describe("Musafir Café Unified App — Security & Integration", () => {
  const ADMIN_TOKEN = "test-super-secret-admin-token-2026";
  let app: ReturnType<typeof createUnifiedApp>;

  beforeEach(() => {
    const db = createTestDb();
    app = createUnifiedApp(db, { ADMIN_TOKEN });
  });

  it("sets security headers and blocks .db / dotfile access", async () => {
    const healthRes = await app.request("/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(healthRes.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");

    const dbRes = await app.request("/musafir_cafe.db");
    expect(dbRes.status).toBe(404);

    const envRes = await app.request("/.env");
    expect(envRes.status).toBe(404);
  });

  it("protects all admin endpoints including orders & reservations PII", async () => {
    for (const path of ["/admin/menu", "/admin/orders", "/admin/reservations", "/admin/sales"]) {
      const res = await app.request(path);
      expect(res.status).toBe(401);
    }
  });

  it("enforces login auth, CSRF binding, and rejects XSS image_url", async () => {
    // Wrong token fails
    const badLogin = await app.request("/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "wrong-token" }),
    });
    expect(badLogin.status).toBe(401);

    // Valid login sets HttpOnly session + csrf_token cookies
    const loginRes = await app.request("/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: ADMIN_TOKEN }),
    });
    expect(loginRes.status).toBe(200);
    const cookies = extractCookies(loginRes);
    expect(cookies.cafe_session).toBeTruthy();
    expect(cookies.csrf_token).toBeTruthy();

    const cookieHeader = `cafe_session=${cookies.cafe_session}; csrf_token=${cookies.csrf_token}`;

    // Missing CSRF token -> 403
    const noCsrf = await app.request("/admin/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        category_id: 1,
        name: "Test Brew",
        description: "Test",
        price_cents: 15000,
      }),
    });
    expect(noCsrf.status).toBe(403);

    // Unsafe javascript: image_url -> 400
    const xssRes = await app.request("/admin/menu", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        "X-CSRF-Token": cookies.csrf_token,
      },
      body: JSON.stringify({
        category_id: 1,
        name: "XSS Brew",
        description: "Test",
        price_cents: 15000,
        image_url: "javascript:alert(1)",
      }),
    });
    expect(xssRes.status).toBe(400);

    // Valid product creation -> immediately visible on BOTH website /api/menu and chatbot /menu
    const createRes = await app.request("/admin/menu", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        "X-CSRF-Token": cookies.csrf_token,
      },
      body: JSON.stringify({
        category_id: 1,
        name: "Buransh Flower Flat White",
        description: "Rhododendron petal reduction with double ristretto",
        price_cents: 26000,
        badge: "Seasonal",
        tags: "coffee,floral",
        available: true,
        is_featured: true,
        dietary_classification: "vegetarian",
      }),
    });
    expect(createRes.status).toBe(201);

    const webMenu = await (await app.request("/api/menu?category=coffee")).json();
    expect(webMenu.data.some((p: any) => p.name === "Buransh Flower Flat White")).toBe(true);

    const botMenu = await (await app.request("/menu")).json();
    expect(botMenu.products.some((p: any) => p.name === "Buransh Flower Flat White")).toBe(true);
  });

  it("computes order totals server-side and syncs website orders to chatbot bestsellers", async () => {
    const orderRes = await app.request("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Aarav",
        phone: "9876543210",
        order_type: "dine-in",
        table_number: "T-4",
        items: [{ name: "Atelier Signature Cortado", quantity: 2 }],
      }),
    });
    expect(orderRes.status).toBe(201);
    const orderBody = await orderRes.json();
    // 2 * 29500 = 59000 + 5% GST (2950) = 61950 paise
    expect(orderBody.grand_total_cents).toBe(61950);
    expect(orderBody.order_ref).toMatch(/^MUS-/);

    const bestsellers = await (await app.request("/bestsellers")).json();
    expect(bestsellers.bestsellers[0].product.name).toBe("Atelier Signature Cortado");
    expect(bestsellers.bestsellers[0].units_sold).toBe(2);
  });

  it("verifies live musafir_cafe.db has 90 real items with images and zero fictional demo items", () => {
    const liveDb = new DatabaseSync(resolve(__dirname, "../musafir_cafe.db"), { readOnly: true });
    const countRow = liveDb.prepare("SELECT COUNT(*) AS cnt FROM products").get() as { cnt: number };
    expect(countRow.cnt).toBe(90);

    const missingImg = liveDb
      .prepare("SELECT COUNT(*) AS cnt FROM products WHERE image_url = '' OR image_url IS NULL")
      .get() as { cnt: number };
    expect(missingImg.cnt).toBe(0);

    const demoRow = liveDb
      .prepare("SELECT COUNT(*) AS cnt FROM products WHERE name IN ('Veg Samosa', 'Paneer Tikka Wrap', 'Aloo Tikki Burger')")
      .get() as { cnt: number };
    expect(demoRow.cnt).toBe(0);
  });
});
