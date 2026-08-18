import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const productInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(140),
  description: z.string().max(4000).default(""),
  price: z.number().min(0).max(1_000_000),
  is_free: z.boolean(),
  thumbnail_url: z.string().max(600).nullable().optional(),
  pdf_path: z.string().max(600).nullable().optional(),
  difficulty: z.string().min(1).max(40),
  build_time: z.string().min(1).max(40),
  published: z.boolean(),
  featured: z.boolean(),
});

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdmin } = await import("./store.server");
    await assertAdmin(context.supabase);
    const sb = context.supabase;
    const [products, orders, settings] = await Promise.all([
      sb.from("products").select("*").order("created_at", { ascending: false }),
      sb
        .from("orders")
        .select("id, amount, payment_status, created_at, products(name), customers(email)")
        .order("created_at", { ascending: false })
        .limit(100),
      sb.from("settings").select("brand_name, support_email, razorpay_key_id").eq("id", 1).maybeSingle(),
    ]);
    const allOrders = orders.data ?? [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: secretRow } = await supabaseAdmin
      .from("settings")
      .select("razorpay_key_secret")
      .eq("id", 1)
      .maybeSingle();
    return {
      products: products.data ?? [],
      orders: allOrders,
      settings: settings.data,
      hasRazorpaySecret: !!secretRow?.razorpay_key_secret?.trim(),
      stats: {
        productCount: products.data?.length ?? 0,
        orderCount: allOrders.length,
        revenue: allOrders
          .filter((o) => o.payment_status === "paid")
          .reduce((s, o) => s + Number(o.amount), 0),
      },
    };
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productInput.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./store.server");
    await assertAdmin(context.supabase);
    const row = {
      name: data.name,
      description: data.description,
      price: data.is_free ? 0 : data.price,
      is_free: data.is_free,
      thumbnail_url: data.thumbnail_url || null,
      pdf_path: data.pdf_path || null,
      difficulty: data.difficulty,
      build_time: data.build_time,
      published: data.published,
      featured: data.featured,
    };
    const q = data.id
      ? context.supabase.from("products").update(row).eq("id", data.id)
      : context.supabase.from("products").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./store.server");
    await assertAdmin(context.supabase);
    const { error } = await context.supabase.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const togglePublish = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), published: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./store.server");
    await assertAdmin(context.supabase);
    const { error } = await context.supabase
      .from("products")
      .update({ published: data.published })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        brand_name: z.string().min(1).max(80),
        support_email: z.string().email().max(160),
        razorpay_key_id: z.string().max(120),
        razorpay_key_secret: z.string().max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./store.server");
    await assertAdmin(context.supabase);
    const secret = data.razorpay_key_secret?.trim();
    const patch = {
      brand_name: data.brand_name,
      support_email: data.support_email,
      razorpay_key_id: data.razorpay_key_id.trim(),
      updated_at: new Date().toISOString(),
      // Empty means "leave the stored secret untouched".
      ...(secret ? { razorpay_key_secret: secret } : {}),
    };
    const { error } = await context.supabase.from("settings").update(patch).eq("id", 1);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Signed upload URL so the admin can push files straight to storage. */
export const createUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        bucket: z.enum(["product-images", "product-pdfs"]),
        filename: z.string().min(1).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./store.server");
    await assertAdmin(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const safe = data.filename.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = `${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await supabaseAdmin.storage.from(data.bucket).createSignedUploadUrl(path);
    if (error || !signed) throw new Error(error?.message ?? "Upload failed");
    return { path, token: signed.token };
  });
