import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const PRODUCT_FIELDS =
  "id, name, description, price, is_free, thumbnail_url, difficulty, build_time, featured, created_at";

export const getStorefront = createServerFn({ method: "GET" }).handler(async () => {
  const { publicClient } = await import("./store.server");
  const sb = publicClient();
  const [products, settings] = await Promise.all([
    sb.from("products").select(PRODUCT_FIELDS).eq("published", true).order("created_at", { ascending: false }),
    sb.from("settings").select("brand_name, support_email, razorpay_key_id").eq("id", 1).maybeSingle(),
  ]);
  const list = await withThumbnails(products.data ?? []);
  return { products: list, settings: settings.data ?? null };
});

export const getProduct = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { publicClient } = await import("./store.server");
    const sb = publicClient();
    const { data: product } = await sb
      .from("products")
      .select(PRODUCT_FIELDS)
      .eq("id", data.id)
      .eq("published", true)
      .maybeSingle();
    if (!product) return { product: null };
    const [withUrl] = await withThumbnails([product]);
    return { product: withUrl ?? null };
  });

const leadInput = z.object({
  product_id: z.string().uuid(),
  email: z.string().email().max(160),
  name: z.string().max(120).optional(),
});

/** Free PDF: capture the email, record the download, hand back a download id. */
export const claimFreeProduct = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => leadInput.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: product } = await supabaseAdmin
      .from("products")
      .select("id, is_free, published, pdf_path")
      .eq("id", data.product_id)
      .maybeSingle();
    if (!product || !product.published || !product.is_free) throw new Error("Product not available");

    const customerId = await upsertCustomer(supabaseAdmin, data.email, data.name);
    const { data: download, error } = await supabaseAdmin
      .from("downloads")
      .insert({ customer_id: customerId, product_id: product.id })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { download_id: download.id };
  });

/** Creates a Razorpay order using the price stored in the database. */
export const createPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => leadInput.parse(input))
  .handler(async ({ data }) => {
    const { razorpayCreds } = await import("./store.server");
    const creds = await razorpayCreds();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: product } = await supabaseAdmin
      .from("products")
      .select("id, name, price, is_free, published")
      .eq("id", data.product_id)
      .maybeSingle();
    if (!product || !product.published || product.is_free) throw new Error("Product not available");
    if (!creds) return { configured: false as const };

    const amountPaise = Math.round(Number(product.price) * 100);
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Basic ${btoa(`${creds.key_id}:${creds.key_secret}`)}`,
      },
      body: JSON.stringify({ amount: amountPaise, currency: "INR", notes: { product_id: product.id } }),
    });
    if (!res.ok) {
      console.error("razorpay order failed", await res.text());
      throw new Error("Could not start the payment. Please try again.");
    }
    const rzp = (await res.json()) as { id: string };

    const customerId = await upsertCustomer(supabaseAdmin, data.email, data.name);
    const { error } = await supabaseAdmin.from("orders").insert({
      customer_id: customerId,
      product_id: product.id,
      amount: Number(product.price),
      payment_status: "pending",
      razorpay_order_id: rzp.id,
    });
    if (error) throw new Error(error.message);

    return {
      configured: true as const,
      key_id: creds.key_id,
      razorpay_order_id: rzp.id,
      amount: amountPaise,
      product_name: product.name,
      email: data.email,
      name: data.name ?? "",
    };
  });

/** Verifies the Razorpay signature server-side before unlocking the PDF. */
export const verifyPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        razorpay_order_id: z.string().min(4).max(120),
        razorpay_payment_id: z.string().min(4).max(120),
        razorpay_signature: z.string().min(10).max(256),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { razorpayCreds } = await import("./store.server");
    const creds = await razorpayCreds();
    if (!creds) throw new Error("Payment system is not configured yet.");
    const { createHmac, timingSafeEqual } = await import("crypto");
    const expected = createHmac("sha256", creds.key_secret)
      .update(`${data.razorpay_order_id}|${data.razorpay_payment_id}`)
      .digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(data.razorpay_signature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error("Payment verification failed");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .update({ payment_status: "paid", razorpay_payment_id: data.razorpay_payment_id })
      .eq("razorpay_order_id", data.razorpay_order_id)
      .select("id, customer_id, product_id")
      .single();
    if (error || !order) throw new Error("Order not found");

    const { data: download, error: dErr } = await supabaseAdmin
      .from("downloads")
      .insert({ customer_id: order.customer_id, product_id: order.product_id, order_id: order.id })
      .select("id")
      .single();
    if (dErr) throw new Error(dErr.message);
    return { download_id: download.id };
  });

/** Resolves a download record into a short-lived signed PDF link. */
export const getDownloadLink = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: dl } = await supabaseAdmin
      .from("downloads")
      .select("id, product_id, order_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!dl) throw new Error("Download not found");

    if (dl.order_id) {
      const { data: order } = await supabaseAdmin
        .from("orders")
        .select("payment_status")
        .eq("id", dl.order_id)
        .maybeSingle();
      if (order?.payment_status !== "paid") throw new Error("Payment not verified");
    }

    const { data: product } = await supabaseAdmin
      .from("products")
      .select("name, pdf_path, is_free, thumbnail_url")
      .eq("id", dl.product_id!)
      .maybeSingle();
    if (!product?.pdf_path) throw new Error("This template has no PDF file yet.");
    if (!dl.order_id && !product.is_free) throw new Error("Payment required");

    const { data: signed, error } = await supabaseAdmin.storage
      .from("product-pdfs")
      .createSignedUrl(product.pdf_path, 60 * 10, { download: true });
    if (error || !signed) throw new Error("Could not create the download link");

    return { url: signed.signedUrl, name: product.name, thumbnail_url: product.thumbnail_url };
  });

/** Thumbnails live in a private bucket, so hand out short-lived signed URLs. */
async function withThumbnails<T extends { thumbnail_url: string | null }>(rows: T[]): Promise<T[]> {
  const paths = rows.map((r) => r.thumbnail_url).filter((p): p is string => !!p && !p.startsWith("http"));
  if (!paths.length) return rows;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage.from("product-images").createSignedUrls(paths, 60 * 60 * 24);
  const map = new Map((data ?? []).map((d) => [d.path ?? "", d.signedUrl]));
  return rows.map((r) =>
    r.thumbnail_url && map.get(r.thumbnail_url)
      ? { ...r, thumbnail_url: map.get(r.thumbnail_url)! }
      : r,
  );
}

async function upsertCustomer(
  sb: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  email: string,
  name?: string,
) {
  const { data, error } = await sb
    .from("customers")
    .upsert({ email: email.toLowerCase(), name: name || null }, { onConflict: "email" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}
