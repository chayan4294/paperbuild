import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { getProduct, claimFreeProduct, createPayment, verifyPayment } from "@/lib/store.functions";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { priceLabel } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const productQuery = (id: string) =>
  queryOptions({ queryKey: ["product", id], queryFn: () => getProduct({ data: { id } }) });

export const Route = createFileRoute("/product/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(productQuery(params.id)),
  head: () => ({
    meta: [
      { title: "Papercraft Template — PaperBuild" },
      { name: "description", content: "Printable papercraft PDF template from PaperBuild." },
      { property: "og:title", content: "Papercraft Template — PaperBuild" },
      { property: "og:description", content: "Printable papercraft PDF template from PaperBuild." },
    ],
  }),
  component: ProductPage,
  errorComponent: () => <p className="p-10 text-center">Could not load this template.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Template not found.</p>,
});

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

function ProductPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(productQuery(id));
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const product = data.product;

  if (!product) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <p className="p-16 text-center text-muted-foreground">This template is not available.</p>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setBusy(true);
    try {
      if (product.is_free) {
        const res = await claimFreeProduct({ data: { product_id: product.id, email, name } });
        navigate({ to: "/download/$id", params: { id: res.download_id } });
        return;
      }
      const order = await createPayment({ data: { product_id: product.id, email, name } });
      if (!order.configured) {
        toast.error("Payment system is not configured yet.");
        return;
      }
      const ok = await loadRazorpay();
      if (!ok || !window.Razorpay) {
        toast.error("Could not load the payment window.");
        return;
      }
      const rzp = new window.Razorpay({
        key: order.key_id,
        order_id: order.razorpay_order_id,
        amount: order.amount,
        currency: "INR",
        name: "PaperBuild",
        description: order.product_name,
        prefill: { email: order.email, name: order.name },
        handler: async (response: Record<string, string>) => {
          try {
            const verified = await verifyPayment({
              data: {
                razorpay_order_id: response['razorpay_order_id']!,
                razorpay_payment_id: response['razorpay_payment_id']!,
                razorpay_signature: response['razorpay_signature']!,
              },
            });
            navigate({ to: "/download/$id", params: { id: verified.download_id } });
          } catch {
            toast.error("We could not verify this payment.");
          }
        },
      });
      rzp.open();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-border bg-secondary">
          {product.thumbnail_url ? (
            <img src={product.thumbnail_url} alt={product.name} className="w-full object-cover" />
          ) : (
            <div className="flex aspect-4/3 items-center justify-center text-muted-foreground">No image</div>
          )}
        </div>
        <div>
          <Badge variant={product.is_free ? "secondary" : "default"}>
            {product.is_free ? "FREE" : "PAID"}
          </Badge>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">{product.name}</h1>
          <p className="mt-4 whitespace-pre-line text-muted-foreground">{product.description}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl border border-border p-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Difficulty</dt>
              <dd className="font-medium">{product.difficulty}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Build time</dt>
              <dd className="font-medium">{product.build_time}</dd>
            </div>
          </dl>
          <p className="mt-6 font-display text-2xl font-bold">{priceLabel(product)}</p>

          {!showForm ? (
            <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={() => setShowForm(true)}>
              {product.is_free ? "GET FREE PDF" : "BUY NOW"}
            </Button>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-border p-5">
              <div>
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <Label htmlFor="name">Name (optional)</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Please wait…" : product.is_free ? "Get my PDF" : "Continue to payment"}
              </Button>
            </form>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
