import { z } from "zod";

/**
 * Shared runtime schemas for the unified Musafir Café application
 * (Website + AI Chatbot + Admin Portal).
 *
 * Prices are stored and transmitted as integer minor currency units (paise for
 * INR; e.g. 29500 = ₹295.00) to avoid floating-point currency errors.
 */

export const dietaryRestrictionSchema = z.enum([
  "vegan",
  "dairy_free",
  "lactose_free",
  "nut_free",
  "gluten_free",
  "vegetarian",
]);
export type DietaryRestriction = z.infer<typeof dietaryRestrictionSchema>;

export const groundingModeSchema = z.enum([
  "none",
  "menu_context",
  "retrieval",
  "retrieval_validation",
]);
export type GroundingMode = z.infer<typeof groundingModeSchema>;

export const productSchema = z.object({
  id: z.number().int().positive(),
  category_id: z.number().int().positive(),
  category: z.string().optional(),
  category_slug: z.string().optional(),
  name: z.string().min(1),
  description: z.string(),
  price_cents: z.number().int().nonnegative(),
  price_inr: z.string().optional(),
  badge: z.string().default(""),
  tags: z.string().default(""),
  image_url: z.string().default(""),
  available: z.boolean(),
  is_featured: z.boolean().default(false),
  dietary_classification: z.string(),
  sort_order: z.number().int().default(0),
  ingredients: z.array(z.string()).default([]),
  allergens: z
    .array(
      z.object({
        name: z.string(),
        verified: z.boolean(),
      })
    )
    .default([]),
});
export type Product = z.infer<typeof productSchema>;

export const productSearchArgsSchema = z.object({
  query: z.string().min(1).max(200),
  limit: z.number().int().min(1).max(50).default(10),
});

export const productGetArgsSchema = z.object({
  id: z.number().int().positive(),
});

export const productFilterArgsSchema = z.object({
  category: z.string().optional(),
  min_price_cents: z.number().int().nonnegative().optional(),
  max_price_cents: z.number().int().nonnegative().optional(),
  dietary: dietaryRestrictionSchema.optional(),
  allergen: z.string().optional(),
  available: z.boolean().optional(),
  temperature: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export const availabilityArgsSchema = z.object({
  id: z.number().int().positive(),
});

export const dietaryArgsSchema = z.object({
  id: z.number().int().positive(),
  restriction: dietaryRestrictionSchema,
});

export const bestsellersArgsSchema = z.object({
  limit: z.number().int().min(1).max(50).default(10),
});

export const salesStatsArgsSchema = z.object({});

export const recommendationArgsSchema = z.object({
  constraints: z
    .object({
      category: z.string().optional(),
      max_price_cents: z.number().int().nonnegative().optional(),
      dietary: dietaryRestrictionSchema.optional(),
      allergen_exclude: z.array(z.string()).default([]),
      taste: z.string().optional(),
      temperature: z.string().optional(),
    })
    .default({}),
  limit: z.number().int().min(1).max(50).default(10),
});

export const toolNameSchema = z.enum([
  "search_products",
  "get_product",
  "filter_products",
  "check_availability",
  "evaluate_dietary",
  "get_bestsellers",
  "get_sales_stats",
  "get_recommendation_candidates",
]);
export type ToolName = z.infer<typeof toolNameSchema>;

export const modelToolCallSchema = z.object({
  type: z.literal("tool"),
  name: toolNameSchema,
  args: z.record(z.string(), z.unknown()).default({}),
});
export type ModelToolCall = z.infer<typeof modelToolCallSchema>;

export const modelFinalSchema = z.object({
  type: z.literal("final"),
  text: z.string().min(1).max(4000),
});
export type ModelFinal = z.infer<typeof modelFinalSchema>;

export const modelResponseSchema = z.discriminatedUnion("type", [
  modelToolCallSchema,
  modelFinalSchema,
]);
export type ModelResponse = z.infer<typeof modelResponseSchema>;

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  conversation_id: z.string().uuid().optional(),
  grounding: groundingModeSchema.optional(),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const chatResponseSchema = z.object({
  reply: z.string(),
  grounding_mode: groundingModeSchema,
  used_tools: z.array(toolNameSchema).default([]),
  products: z.array(productSchema).default([]),
  prompt_version: z.string().optional(),
});
export type ChatResponse = z.infer<typeof chatResponseSchema>;

// Website Order & Reservation Schemas (strictly validated at the boundary)
export const orderItemInputSchema = z.object({
  product_id: z.number().int().positive().optional(),
  name: z.string().min(1).max(160),
  quantity: z.number().int().min(1).max(50),
});

export const createOrderSchema = z.object({
  customer_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(6).max(25),
  order_type: z.enum(["delivery", "pickup", "dine-in"]).default("delivery"),
  address: z.string().trim().max(400).default(""),
  table_number: z.string().trim().max(20).default(""),
  notes: z.string().trim().max(500).default(""),
  items: z.array(orderItemInputSchema).min(1).max(50),
  payment_method: z.enum(["upi-qr", "card", "cash", "pay-at-cafe"]).default("upi-qr"),
  payment_utr: z.string().trim().max(80).default(""),
  coupon_code: z.string().trim().max(40).default(""),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const createReservationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(6).max(25),
  guests: z.number().int().min(1).max(30),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)"),
  time: z.string().trim().min(1).max(20),
  seating_area: z.string().trim().max(80).default(""),
  requests: z.string().trim().max(500).default(""),
});
export type CreateReservationInput = z.infer<typeof createReservationSchema>;

export const orderStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "preparing", "completed", "cancelled"]),
});

export const reservationStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "seated", "completed", "cancelled"]),
});
