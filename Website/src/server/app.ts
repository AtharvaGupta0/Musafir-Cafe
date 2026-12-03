import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { serveStatic } from "@hono/node-server/serve-static";
import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { getSqlite, wrapSqlite } from "../../db/client";
import { formatPriceInr, readAll, readOne } from "./lib/db";
import { filterProducts, getBestsellers, getSalesStats } from "./lib/menu";
import { runConversation, PROMPT_VERSION } from "./lib/orchestration";
import { createConversationState, type ConversationState } from "./lib/state";
import {
  adminProductSchema,
  allergenVerifiedSchema,
  deleteProductAdmin,
  getProductAdmin,
  importSalesCsvAdmin,
  ingredientIdsSchema,
  listAllergens,
  listCategoriesAdmin,
  listIngredients,
  listOrdersAdmin,
  listProductAllergens,
  listProductIngredients,
  listProductsAdmin,
  listReservationsAdmin,
  listSalesAdmin,
  recordSaleAdmin,
  salesStatsAdmin,
  setAllergenVerified,
  setProductIngredients,
  updateOrderStatusAdmin,
  updateReservationStatusAdmin,
  upsertProductAdmin,
  type AdminProductInput,
} from "./lib/admin";
import {
  adminSessionCookie,
  clearAdminSessionCookie,
  clearCsrfTokenCookie,
  createSession,
  csrfTokenCookie,
  destroySession,
  getSession,
  hashToken,
  sessionIdFromCookie,
  validateSessionCsrf,
  verifyToken,
} from "./lib/admin-auth";
import {
  createProvider,
  GENERATION_MAX_OUTPUT_TOKENS,
  GENERATION_TEMPERATURE,
  getInferenceConfigFromEnv,
} from "./inference";
import {
  chatRequestSchema,
  createOrderSchema,
  createReservationSchema,
  orderStatusSchema,
  reservationStatusSchema,
  type ChatResponse,
  type GroundingMode,
} from "@shared/schema";

export interface AppEnvConfig {
  ADMIN_TOKEN?: string;
  GEMINI_API_KEY?: string;
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  AI_REQUEST_TIMEOUT_MS?: string;
  MAX_CONVERSATION_TURNS?: string;
  MAX_MESSAGE_LENGTH?: string;
  CORS_ALLOW_ORIGINS?: string;
}

const DEFAULT_MAX_MESSAGE_LENGTH = 2000;
const DEFAULT_MAX_TURNS = 10;
const PRODUCTION_GROUNDING: GroundingMode = "retrieval_validation";

// In-memory rate limiters & conversation state (single-node server)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const endpointHits = new Map<string, { count: number; resetAt: number }>();
const conversations = new Map<string, Array<{ role: "user" | "assistant"; content: string }>>();
const conversationStates = new Map<string, ConversationState>();

function getClientIp(c: any): string {
  return (
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip") ||
    "127.0.0.1"
  );
}

function checkRateLimit(bucket: string, ip: string, max: number, windowMs: number): void {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = endpointHits.get(key);
  if (!entry || now > entry.resetAt) {
    endpointHits.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count++;
  if (entry.count > max) {
    const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new HTTPException(429, {
      message: `Too many requests. Please try again in ${retrySec}s.`,
    });
  }
}

function checkLoginThrottle(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (entry && now < entry.resetAt && entry.count >= 5) {
    const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new HTTPException(429, {
      message: `Too many failed login attempts. Retry after ${retrySec}s.`,
    });
  }
}

function recordLoginFailure(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60_000 });
  } else {
    entry.count++;
  }
}

function clearLoginFailures(ip: string): void {
  loginAttempts.delete(ip);
}

function requireAdmin(c: any): { sessionId: string } {
  const sessionId = sessionIdFromCookie(c.req.header("Cookie"));
  if (!sessionId || !getSession(sessionId)) {
    throw new HTTPException(401, { message: "Authentication required." });
  }
  return { sessionId };
}

function requireCsrf(c: any): void {
  const cookieHeader = c.req.header("Cookie") ?? null;
  const sessionId = sessionIdFromCookie(cookieHeader);
  const headerToken = c.req.header("X-CSRF-Token") ?? null;
  if (!sessionId || !getSession(sessionId)) {
    throw new HTTPException(401, { message: "Authentication required." });
  }
  if (!validateSessionCsrf(sessionId, cookieHeader, headerToken)) {
    throw new HTTPException(403, { message: "Invalid or missing CSRF token." });
  }
}

function isHttpsRequest(c: any): boolean {
  const forwardedProto = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  return c.req.url.startsWith("https://") || forwardedProto === "https";
}

function getRequestOrigin(c: any): string {
  const url = new URL(c.req.url);
  const proto = isHttpsRequest(c) ? "https" : url.protocol.replace(/:$/, "");
  const host =
    c.req.header("x-forwarded-host")?.split(",")[0]?.trim() ||
    c.req.header("host")?.trim() ||
    url.host;
  return `${proto}://${host}`;
}

export function createUnifiedApp(sqliteOverride?: DatabaseSync, envOverride?: AppEnvConfig) {
  const sqlite = sqliteOverride ?? getSqlite();
  const db = wrapSqlite(sqlite);
  const env: AppEnvConfig = {
    ADMIN_TOKEN: process.env.ADMIN_TOKEN,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_MODEL: process.env.AI_MODEL,
    AI_REQUEST_TIMEOUT_MS: process.env.AI_REQUEST_TIMEOUT_MS,
    MAX_CONVERSATION_TURNS: process.env.MAX_CONVERSATION_TURNS,
    MAX_MESSAGE_LENGTH: process.env.MAX_MESSAGE_LENGTH,
    CORS_ALLOW_ORIGINS: process.env.CORS_ALLOW_ORIGINS,
    ...envOverride,
  };

  const app = new Hono();

  // Security headers on every response
  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "SAMEORIGIN");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    c.header("Cross-Origin-Opener-Policy", "same-origin");
    c.header("Cross-Origin-Resource-Policy", "same-origin");
    c.header(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "form-action 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        "connect-src 'self'",
      ].join("; ")
    );
    const proto = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (c.req.url.startsWith("https://") ? "https" : "http");
    if (proto === "https") {
      c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
  });

  // Strict CORS (same-origin by default; optional explicit allowlist)
  const allowedOrigins = (env.CORS_ALLOW_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  app.use("*", async (c, next) => {
    const origin = c.req.header("Origin");
    if (!origin) return next();
    const requestOrigin = getRequestOrigin(c);
    if (origin === requestOrigin || allowedOrigins.includes(origin)) {
      return cors({
        origin,
        credentials: true,
        allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowHeaders: ["Content-Type", "X-CSRF-Token"],
      })(c, next);
    }
    if (c.req.method === "OPTIONS") {
      return c.text("Forbidden", 403);
    }
    return next();
  });

  // ---------------------------------------------------------------------------
  // Health & Public Website APIs
  // ---------------------------------------------------------------------------
  app.get("/health", (c) => {
    return c.json({ ok: true, service: "musafir-cafe-unified", prompt_version: PROMPT_VERSION });
  });

  app.get("/api/categories", async (c) => {
    const rows = await readAll(
      db,
      `SELECT c.id, c.slug, c.name, c.description, c.icon, c.page, c.sort_order,
              COUNT(p.id) AS item_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.available = 1
       GROUP BY c.id
       ORDER BY c.sort_order, c.name`
    );
    return c.json({ success: true, data: rows });
  });

  app.get("/api/menu", async (c) => {
    const category = c.req.query("category")?.trim();
    const search = c.req.query("search")?.trim();
    const featured = c.req.query("featured");

    let sql = `
      SELECT p.id, p.category_id, p.name, p.description, p.price_cents,
             p.badge, p.tags, p.image_url, p.available, p.is_featured,
             p.dietary_classification, p.sort_order,
             c.slug AS category_slug, c.name AS category_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.available = 1
    `;
    const params: unknown[] = [];

    if (search) {
      const q = `%${search}%`;
      sql += " AND (p.name LIKE ? OR p.description LIKE ? OR p.tags LIKE ?)";
      params.push(q, q, q);
    } else if (featured === "1" || featured === "true") {
      sql += " AND p.is_featured = 1";
    } else if (category) {
      sql += " AND c.slug = ?";
      params.push(category);
    }

    sql += " ORDER BY c.sort_order, p.sort_order, p.name";
    const rows = await readAll(db, sql, params);
    const data = rows.map((r) => {
      const row = r as Record<string, unknown>;
      const priceCents = Number(row.price_cents);
      return {
        id: Number(row.id),
        category_id: Number(row.category_id),
        category_slug: String(row.category_slug),
        category_name: String(row.category_name),
        name: String(row.name),
        description: String(row.description ?? ""),
        price: Math.round(priceCents / 100),
        price_cents: priceCents,
        price_inr: formatPriceInr(priceCents),
        badge: String(row.badge ?? ""),
        tags: String(row.tags ?? ""),
        image_url: String(row.image_url ?? ""),
        is_available: Boolean(row.available),
        is_featured: Boolean(row.is_featured),
        dietary_classification: String(row.dietary_classification),
      };
    });

    return c.json({ success: true, count: data.length, data });
  });

  app.get("/api/stats", async (c) => {
    const categories = await readAll(
      db,
      `SELECT c.slug, c.name, COUNT(p.id) AS count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.available = 1
       GROUP BY c.id ORDER BY c.sort_order`
    );
    const totalRow = (await readOne(
      db,
      "SELECT COUNT(*) AS cnt FROM products WHERE available = 1"
    )) as { cnt: number };
    return c.json({
      success: true,
      stats: {
        categories_count: categories.length,
        items_count: Number(totalRow?.cnt ?? 0),
        categories,
      },
    });
  });

  // Server-validated Order creation (recomputes prices from SQLite; records sales_transaction)
  app.post("/api/orders", async (c) => {
    checkRateLimit("orders", getClientIp(c), 15, 60_000);
    const body = await c.req.json().catch(() => null);
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid order details." });
    }
    const input = parsed.data;
    if (input.order_type === "delivery" && input.address.length < 5) {
      throw new HTTPException(400, { message: "Delivery address is required." });
    }

    // Resolve each ordered item against the real products table
    const resolvedItems: Array<{
      product_id: number;
      name: string;
      quantity: number;
      unit_price_cents: number;
    }> = [];

    for (const item of input.items) {
      const row = item.product_id
        ? await readOne(
            db,
            "SELECT id, name, price_cents, available FROM products WHERE id = ?",
            [item.product_id]
          )
        : await readOne(
            db,
            "SELECT id, name, price_cents, available FROM products WHERE LOWER(name) = LOWER(?)",
            [item.name]
          );

      if (!row) {
        throw new HTTPException(400, { message: `Menu item not found: ${item.name}` });
      }
      const p = row as { id: number; name: string; price_cents: number; available: number };
      if (!p.available) {
        throw new HTTPException(400, { message: `Item is currently unavailable: ${p.name}` });
      }
      resolvedItems.push({
        product_id: Number(p.id),
        name: String(p.name),
        quantity: item.quantity,
        unit_price_cents: Number(p.price_cents),
      });
    }

    const subtotalCents = resolvedItems.reduce(
      (sum, item) => sum + item.quantity * item.unit_price_cents,
      0
    );
    const deliveryFeeCents =
      input.order_type === "delivery" && subtotalCents < 79900 ? 4900 : 0;
    const taxCents = Math.round(subtotalCents * 0.05);
    const normalizedCoupon = input.coupon_code.trim().toUpperCase();
    const discountCents =
      normalizedCoupon === "MUSAFIR10" ? Math.round(subtotalCents * 0.1) : 0;
    const grandTotalCents = Math.max(
      0,
      subtotalCents + deliveryFeeCents + taxCents - discountCents
    );
    const orderRef = `MUS-${randomBytes(3).toString("hex").toUpperCase()}`;

    sqlite.exec("BEGIN");
    try {
      const orderInfo = sqlite
        .prepare(
          `INSERT INTO orders (
             order_ref, customer_name, phone, order_type, address, table_number,
             notes, items_json, subtotal_cents, delivery_fee_cents, tax_cents,
             discount_cents, grand_total_cents, payment_method, payment_utr, status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
        )
        .run(
          orderRef,
          input.customer_name,
          input.phone,
          input.order_type,
          input.address,
          input.table_number,
          input.notes,
          JSON.stringify(resolvedItems),
          subtotalCents,
          deliveryFeeCents,
          taxCents,
          discountCents,
          grandTotalCents,
          input.payment_method,
          input.payment_utr
        );
      const orderId = Number(orderInfo.lastInsertRowid);

      // Sync to sales_transactions so AI chatbot bestsellers stay live
      const txInfo = sqlite
        .prepare("INSERT INTO sales_transactions (total_cents, order_id) VALUES (?, ?)")
        .run(grandTotalCents, orderId);
      const txId = Number(txInfo.lastInsertRowid);

      const insertTxItem = sqlite.prepare(
        `INSERT INTO transaction_items (transaction_id, product_id, quantity, unit_price_cents)
         VALUES (?, ?, ?, ?)`
      );
      for (const item of resolvedItems) {
        insertTxItem.run(txId, item.product_id, item.quantity, item.unit_price_cents);
      }

      sqlite.exec("COMMIT");
      return c.json(
        {
          success: true,
          order_id: orderId,
          order_ref: orderRef,
          items: resolvedItems,
          subtotal_cents: subtotalCents,
          delivery_fee_cents: deliveryFeeCents,
          tax_cents: taxCents,
          discount_cents: discountCents,
          grand_total_cents: grandTotalCents,
          grand_total_inr: formatPriceInr(grandTotalCents),
        },
        201
      );
    } catch (err) {
      sqlite.exec("ROLLBACK");
      throw err;
    }
  });

  app.post("/api/reservations", async (c) => {
    checkRateLimit("reservations", getClientIp(c), 15, 60_000);
    const body = await c.req.json().catch(() => null);
    const parsed = createReservationSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid reservation details." });
    }
    const input = parsed.data;
    const resRef = `RES-${randomBytes(3).toString("hex").toUpperCase()}`;

    const info = sqlite
      .prepare(
        `INSERT INTO reservations (
           res_ref, name, phone, guests, date, time, seating_area, requests, advance_fee_cents
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 50000)`
      )
      .run(
        resRef,
        input.name,
        input.phone,
        input.guests,
        input.date,
        input.time,
        input.seating_area,
        input.requests
      );

    return c.json(
      {
        success: true,
        reservation_id: Number(info.lastInsertRowid),
        res_ref: resRef,
        advance_fee_cents: 50000,
        advance_fee_inr: formatPriceInr(50000),
      },
      201
    );
  });

  // ---------------------------------------------------------------------------
  // AI Chatbot Public APIs (shared SQLite retrieval + deterministic validation)
  // ---------------------------------------------------------------------------
  app.get("/menu", async (c) => {
    const products = await filterProducts(db, { limit: 100 });
    return c.json({ products });
  });

  app.get("/bestsellers", async (c) => {
    const items = await getBestsellers(db, 10);
    return c.json({ bestsellers: items });
  });

  app.get("/sales-stats", async (c) => {
    const stats = await getSalesStats(db);
    return c.json({ stats });
  });

  app.post("/chat", async (c) => {
    checkRateLimit("chat", getClientIp(c), 30, 60_000);

    const body = await c.req.json().catch(() => null);
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid chat request." });
    }

    const maxMsgLen = Number(env.MAX_MESSAGE_LENGTH ?? DEFAULT_MAX_MESSAGE_LENGTH);
    if (parsed.data.message.length > maxMsgLen) {
      throw new HTTPException(400, {
        message: `Message exceeds ${maxMsgLen} character limit.`,
      });
    }

    const config = getInferenceConfigFromEnv(env as Record<string, string | undefined>);
    if (!config.apiKey && config.provider === "gemini") {
      throw new HTTPException(503, {
        message: "AI assistant is not configured (missing GEMINI_API_KEY).",
      });
    }

    const provider = createProvider(config);
    const convId = parsed.data.conversation_id ?? crypto.randomUUID();
    const maxTurns = Number(env.MAX_CONVERSATION_TURNS ?? DEFAULT_MAX_TURNS);
    const history = conversations.get(convId) ?? [];
    const state = conversationStates.get(convId) ?? createConversationState();

    const {
      reply,
      groundingMode: usedMode,
      usedTools,
      products,
      state: nextState,
    } = await runConversation(
      {
        db,
        provider,
        groundingMode: PRODUCTION_GROUNDING,
        maxMessageLength: maxMsgLen,
        maxTurns,
        state,
      },
      parsed.data.message,
      history
    );

    history.push({ role: "user", content: parsed.data.message });
    history.push({ role: "assistant", content: reply });
    conversations.set(convId, history.slice(-maxTurns));
    conversationStates.set(convId, nextState);

    const response: ChatResponse = {
      reply,
      grounding_mode: usedMode as GroundingMode,
      used_tools: usedTools,
      products,
      prompt_version: PROMPT_VERSION,
    };

    return c.json({ ...response, conversation_id: convId });
  });

  // ---------------------------------------------------------------------------
  // Unified Admin Auth & Management APIs
  // ---------------------------------------------------------------------------
  app.post("/admin/login", async (c) => {
    const ip = getClientIp(c);
    checkLoginThrottle(ip);

    const expectedToken = env.ADMIN_TOKEN;
    if (!expectedToken) {
      throw new HTTPException(401, { message: "Admin authentication is not configured." });
    }

    const body = await c.req.json<{ token?: unknown }>().catch(() => ({ token: "" }));
    const candidate = typeof body?.token === "string" ? body.token : "";
    const storedHash = hashToken(expectedToken);

    if (!verifyToken(candidate, storedHash)) {
      recordLoginFailure(ip);
      throw new HTTPException(401, { message: "Invalid admin token." });
    }

    clearLoginFailures(ip);
    const ttlMs = 3600_000;
    const { sessionId, csrfToken } = createSession(expectedToken, ttlMs);
    const isHttps = isHttpsRequest(c);

    c.header("Set-Cookie", adminSessionCookie(sessionId, isHttps), { append: true });
    c.header("Set-Cookie", csrfTokenCookie(csrfToken, isHttps), { append: true });
    return c.json({ ok: true });
  });

  app.post("/admin/logout", (c) => {
    const { sessionId } = requireAdmin(c);
    requireCsrf(c);
    destroySession(sessionId);
    const isHttps = isHttpsRequest(c);
    c.header("Set-Cookie", clearAdminSessionCookie(isHttps), { append: true });
    c.header("Set-Cookie", clearCsrfTokenCookie(isHttps), { append: true });
    return c.json({ ok: true });
  });

  app.get("/admin/categories", async (c) => {
    requireAdmin(c);
    const categories = await listCategoriesAdmin(db);
    return c.json({ categories });
  });

  app.get("/admin/menu", async (c) => {
    requireAdmin(c);
    const products = await listProductsAdmin(db);
    return c.json({ products });
  });

  app.get("/admin/menu/:id", async (c) => {
    requireAdmin(c);
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new HTTPException(400, { message: "Invalid product id." });
    }
    const product = await getProductAdmin(db, id);
    if (!product) throw new HTTPException(404, { message: "Product not found." });
    return c.json({ product });
  });

  const upsertMenuHandler = async (c: any) => {
    requireAdmin(c);
    requireCsrf(c);
    const body = await c.req.json().catch(() => null);
    const parsed = adminProductSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid product payload." });
    }
    const result = await upsertProductAdmin(db, parsed.data as AdminProductInput);
    return c.json(result, result.created ? 201 : 200);
  };
  app.post("/admin/menu", upsertMenuHandler);
  app.put("/admin/menu", upsertMenuHandler);

  app.delete("/admin/menu/:id", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new HTTPException(400, { message: "Invalid product id." });
    }
    const result = await deleteProductAdmin(db, id);
    return c.json(result);
  });

  app.get("/admin/ingredients", async (c) => {
    requireAdmin(c);
    const ingredients = await listIngredients(db);
    return c.json({ ingredients });
  });

  app.get("/admin/allergens", async (c) => {
    requireAdmin(c);
    const allergens = await listAllergens(db);
    return c.json({ allergens });
  });

  app.get("/admin/menu/:id/ingredients", async (c) => {
    requireAdmin(c);
    const id = Number(c.req.param("id"));
    const ingredients = await listProductIngredients(db, id);
    return c.json({ ingredients });
  });

  app.put("/admin/menu/:id/ingredients", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const id = Number(c.req.param("id"));
    const body = await c.req.json<{ ingredient_ids?: unknown }>().catch(() => ({}));
    const parsed = ingredientIdsSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid ingredient list." });
    }
    await setProductIngredients(db, id, parsed.data.ingredient_ids);
    return c.json({ id });
  });

  app.get("/admin/menu/:id/allergens", async (c) => {
    requireAdmin(c);
    const id = Number(c.req.param("id"));
    const allergens = await listProductAllergens(db, id);
    return c.json({ allergens });
  });

  app.put("/admin/menu/:id/allergens/:allergenId/verified", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const id = Number(c.req.param("id"));
    const allergenId = Number(c.req.param("allergenId"));
    const body = await c.req.json<{ verified?: unknown }>().catch(() => ({}));
    const parsed = allergenVerifiedSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid verified flag." });
    }
    await setAllergenVerified(db, id, allergenId, parsed.data.verified);
    return c.json({ id, allergenId, verified: parsed.data.verified });
  });

  app.get("/admin/sales", async (c) => {
    requireAdmin(c);
    const [sales, stats] = await Promise.all([listSalesAdmin(db), salesStatsAdmin(db)]);
    return c.json({ list: sales, sales, stats });
  });

  app.post("/admin/sales", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const body = await c.req.json<any>().catch(() => null);
    if (!body || !Array.isArray(body.items)) {
      throw new HTTPException(400, { message: "Invalid sale items." });
    }
    const result = await recordSaleAdmin(db, { items: body.items });
    return c.json(result, 201);
  });

  app.post("/admin/sales/import", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const raw = await c.req.text();
    if (raw.length > 5 * 1024 * 1024) {
      throw new HTTPException(413, { message: "CSV exceeds 5 MB limit." });
    }
    let csv = raw;
    if (c.req.header("Content-Type")?.includes("application/json")) {
      try {
        const parsed = JSON.parse(raw) as { csv?: unknown };
        csv = typeof parsed.csv === "string" ? parsed.csv : "";
      } catch {
        throw new HTTPException(400, { message: "Invalid JSON payload." });
      }
    }
    const result = await importSalesCsvAdmin(db, csv);
    return c.json(result);
  });

  app.get("/admin/orders", async (c) => {
    requireAdmin(c);
    const orders = await listOrdersAdmin(db);
    return c.json({ orders });
  });

  app.patch("/admin/orders/:id", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new HTTPException(400, { message: "Invalid order id." });
    }
    const body = await c.req.json().catch(() => null);
    const parsed = orderStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid order status." });
    }
    const updated = await updateOrderStatusAdmin(db, id, parsed.data.status);
    if (!updated) throw new HTTPException(404, { message: "Order not found." });
    return c.json({ id, status: parsed.data.status });
  });

  app.get("/admin/reservations", async (c) => {
    requireAdmin(c);
    const reservations = await listReservationsAdmin(db);
    return c.json({ reservations });
  });

  app.patch("/admin/reservations/:id", async (c) => {
    requireAdmin(c);
    requireCsrf(c);
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new HTTPException(400, { message: "Invalid reservation id." });
    }
    const body = await c.req.json().catch(() => null);
    const parsed = reservationStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid reservation status." });
    }
    const updated = await updateReservationStatusAdmin(db, id, parsed.data.status);
    if (!updated) throw new HTTPException(404, { message: "Reservation not found." });
    return c.json({ id, status: parsed.data.status });
  });

  // Admin SPA fallback & static website serving
  app.use("/admin/*", serveStatic({ root: "./public" }));
  app.get("/admin", serveStatic({ path: "./public/admin/index.html" }));

  // Serve public static assets (blocks dotfiles / db files) + cache static assets
  app.use("*", async (c, next) => {
    const pathname = new URL(c.req.url).pathname;
    if (pathname.includes("..") || /\/\./.test(pathname) || pathname.endsWith(".db")) {
      return c.text("Not Found", 404);
    }
    await next();
    if (
      pathname.startsWith("/images/") ||
      pathname.startsWith("/css/") ||
      pathname.startsWith("/js/") ||
      pathname.startsWith("/widget/") ||
      pathname.startsWith("/admin/assets/")
    ) {
      c.header("Cache-Control", "public, max-age=604800");
    }
  });
  app.use("*", serveStatic({ root: "./public" }));
  app.get("/", serveStatic({ path: "./public/index.html" }));

  app.onError((err, c) => {
    if (!(err instanceof HTTPException) || err.status >= 500) {
      console.error("[server]", err instanceof Error ? err.message : err);
    }
    const status = err instanceof HTTPException ? err.status : 500;
    const message =
      err instanceof HTTPException ? (err.message as string) : "Internal server error.";
    return c.json({ error: message }, status);
  });

  return app;
}
