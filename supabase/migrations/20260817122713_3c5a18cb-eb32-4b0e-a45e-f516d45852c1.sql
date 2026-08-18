ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS razorpay_key_secret text NOT NULL DEFAULT '';

-- Public visitors must not be able to read the secret column.
REVOKE SELECT ON public.settings FROM anon;
REVOKE SELECT ON public.settings FROM authenticated;
GRANT SELECT (id, brand_name, support_email, razorpay_key_id, updated_at) ON public.settings TO anon;
GRANT SELECT (id, brand_name, support_email, razorpay_key_id, updated_at) ON public.settings TO authenticated;
GRANT UPDATE ON public.settings TO authenticated;
GRANT ALL ON public.settings TO service_role;