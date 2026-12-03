import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createUnifiedApp } from "../src/server/app";
import { createProvider } from "../src/server/inference/adapter";
import { validateReply } from "../src/server/lib/validation";
import { inheritIntoArgs, createConversationState } from "../src/server/lib/state";
import { wrapSqlite } from "../db/client";
import { ensureDatabasePopulated } from "../db/seed";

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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes Gemini native functionCall parts (e.g. tools:filter_products) instead of crashing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    functionCall: {
                      name: "tools:filter_products",
                      args: { max_price_cents: 20000, limit: 5 },
                    },
                  },
                ],
              },
              finishReason: "STOP",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = createProvider({
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKey: "fake-key-for-test",
      timeoutMs: 5000,
    });
    const out = await provider.generate([
      { role: "system", content: 'Output { "type": "final", "text": "..." }' },
      { role: "user", content: "Something under ₹200" },
    ]);
    const parsed = JSON.parse(out.text);
    expect(parsed).toEqual({
      type: "tool",
      name: "filter_products",
      args: { max_price_cents: 20000, limit: 5 },
    });
    const sentBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(sentBody.generationConfig.responseMimeType).toBe("application/json");
  });

  it("allows echoing customer price ceiling in validateReply while catching wrong product prices", async () => {
    const db = wrapSqlite(createTestDb());
    const products = [
      {
        id: 1,
        category_id: 1,
        category: "Coffee & Drinks",
        name: "Atelier Signature Cortado",
        description: "Double ristretto, oat milk",
        price_cents: 29500,
        price_inr: "₹295.00",
        badge: "",
        tags: "",
        image_url: "",
        available: true,
        is_featured: true,
        dietary_classification: "dairy_free",
        sort_order: 1,
        ingredients: [],
        allergens: [],
      },
    ];

    const validCeiling = await validateReply({
      reply: "Here are options under ₹300: Atelier Signature Cortado (₹295.00).",
      products,
      db,
      constraints: { maxPriceCents: 30000 },
    });
    expect(validCeiling.valid).toBe(true);

    const wrongPrice = await validateReply({
      reply: "Atelier Signature Cortado costs ₹120.00.",
      products,
      db,
      constraints: { maxPriceCents: 30000 },
    });
    expect(wrongPrice.valid).toBe(false);
  });

  it("inherits conversation constraints inside recommendation constraints object", () => {
    const state = {
      ...createConversationState(),
      category: "coffee",
      maxPriceCents: 30000,
    };
    const merged = inheritIntoArgs(state, "get_recommendation_candidates", {
      constraints: { allergen_exclude: [] },
    });
    expect((merged.constraints as Record<string, unknown>).category).toBe("coffee");
    expect((merged.constraints as Record<string, unknown>).max_price_cents).toBe(30000);
  });

  it("uses same-origin apiBase in widget source instead of hardcoded localhost:8787 fallback", () => {
    const widgetSrc = readFileSync(resolve(__dirname, "../src/client/widget/widget.ts"), "utf8");
    expect(widgetSrc).not.toContain("localhost:8787");
  });

  it("auto-seeds an empty SQLite database idempotently for Render cold starts", () => {
    const freshDb = new DatabaseSync(":memory:");
    freshDb.exec("PRAGMA foreign_keys = ON;");
    freshDb.exec(readFileSync(resolve(__dirname, "../db/schema.sql"), "utf8"));

    expect(ensureDatabasePopulated(freshDb)).toBe(true);
    const firstCount = freshDb.prepare("SELECT COUNT(*) AS cnt FROM products").get() as { cnt: number };
    expect(firstCount.cnt).toBe(90);

    // Calling again does not wipe or duplicate existing rows
    expect(ensureDatabasePopulated(freshDb)).toBe(false);
    const secondCount = freshDb.prepare("SELECT COUNT(*) AS cnt FROM products").get() as { cnt: number };
    expect(secondCount.cnt).toBe(90);
  });

  it("honors X-Forwarded-Proto=https behind Render proxy for Secure cookies and CORS", async () => {
    const loginRes = await app.request("http://musafir-cafe.onrender.com/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-Proto": "https",
        "X-Forwarded-Host": "musafir-cafe.onrender.com",
        Origin: "https://musafir-cafe.onrender.com",
      },
      body: JSON.stringify({ token: ADMIN_TOKEN }),
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get("Access-Control-Allow-Origin")).toBe("https://musafir-cafe.onrender.com");
    const setCookies = loginRes.headers.getSetCookie?.() ?? [];
    expect(setCookies.some((c) => c.includes("; Secure"))).toBe(true);
    expect(loginRes.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");
  });

  it("sets Content-Security-Policy, COOP, and CORP headers on responses", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(res.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
  });

  it("ignores client-tampered prices/discounts and returns authoritative breakdown on POST /api/orders", async () => {
    const orderRes = await app.request("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Tamper Test",
        phone: "9876543210",
        order_type: "delivery",
        address: "Bidholi Road, Dehradun",
        items: [{ name: "Atelier Signature Cortado", quantity: 1, price: 1 }],
        coupon_code: "MUSAFIR10",
        grand_total_cents: 100,
        discount_cents: 99999,
      }),
    });
    expect(orderRes.status).toBe(201);
    const body = await orderRes.json();
    // Cortado = 29500 paise; delivery (<79900) = 4900; 5% tax = 1475; MUSAFIR10 10% off subtotal = 2950
    // Grand total = 29500 + 4900 + 1475 - 2950 = 32925 paise
    expect(body.subtotal_cents).toBe(29500);
    expect(body.delivery_fee_cents).toBe(4900);
    expect(body.tax_cents).toBe(1475);
    expect(body.discount_cents).toBe(2950);
    expect(body.grand_total_cents).toBe(32925);
    expect(body.items).toEqual([
      {
        product_id: 1,
        name: "Atelier Signature Cortado",
        quantity: 1,
        unit_price_cents: 29500,
      },
    ]);
  });

  it("has no unsafe innerHTML interpolation in cart.js or order.html", () => {
    const cartJs = readFileSync(resolve(__dirname, "../public/cart.js"), "utf8");
    const orderHtml = readFileSync(resolve(__dirname, "../public/order.html"), "utf8");
    expect(cartJs).not.toContain(".innerHTML");
    expect(orderHtml).not.toContain(".innerHTML");
  });
});
