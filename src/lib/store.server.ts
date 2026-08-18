import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Publishable-key client for public, read-only data (RLS applies as anon). */
export function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/**
 * Server-side admin gate. The role lives in the database and is checked with
 * the caller's own session; nothing the browser sends can influence it.
 */
export async function assertAdmin(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase.rpc("is_admin");
  if (error || data !== true) throw new Error("Access denied");
}

export async function razorpayCreds() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("settings")
    .select("razorpay_key_id, razorpay_key_secret")
    .eq("id", 1)
    .maybeSingle();
  const key_id = data?.razorpay_key_id?.trim();
  // Settings win; the backend secret stays as a fallback.
  const key_secret = data?.razorpay_key_secret?.trim() || process.env["RAZORPAY_KEY_SECRET"]?.trim();
  if (!key_id || !key_secret) return null;
  return { key_id, key_secret };
}
