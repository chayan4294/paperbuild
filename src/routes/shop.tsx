import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { getStorefront } from "@/lib/store.functions";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ProductCard, type StoreProduct } from "@/components/product-card";
import { Button } from "@/components/ui/button";

const storefrontQuery = queryOptions({
  queryKey: ["storefront"],
  queryFn: () => getStorefront(),
});

export const Route = createFileRoute("/shop")({
  validateSearch: z.object({ filter: z.enum(["all", "free", "paid"]).default("all") }),
  loader: ({ context }) => context.queryClient.ensureQueryData(storefrontQuery),
  head: () => ({
    meta: [
      { title: "Shop — PaperBuild Papercraft Templates" },
      { name: "description", content: "Browse every free and premium PaperBuild papercraft PDF template." },
      { property: "og:title", content: "Shop — PaperBuild Papercraft Templates" },
      {
        property: "og:description",
        content: "Browse every free and premium PaperBuild papercraft PDF template.",
      },
    ],
  }),
  component: Shop,
  errorComponent: () => <p className="p-10 text-center">Could not load the shop.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Not found.</p>,
});

function Shop() {
  const { data } = useSuspenseQuery(storefrontQuery);
  const { filter } = Route.useSearch();
  const brand = data.settings?.brand_name ?? "PaperBuild";
  const all = (data.products ?? []) as StoreProduct[];
  const products =
    filter === "free" ? all.filter((p) => p.is_free) : filter === "paid" ? all.filter((p) => !p.is_free) : all;

  return (
    <div className="min-h-screen">
      <SiteHeader brand={brand} />
      <main className="mx-auto max-w-6xl px-5 py-12">
        <h1 className="font-display text-3xl font-bold tracking-tight">Shop</h1>
        <div className="mt-6 flex gap-2">
          {(["all", "free", "paid"] as const).map((f) => (
            <Button key={f} asChild size="sm" variant={filter === f ? "default" : "outline"}>
              <Link to="/shop" search={{ filter: f }} className="capitalize">
                {f}
              </Link>
            </Button>
          ))}
        </div>
        {products.length === 0 ? (
          <p className="mt-12 text-muted-foreground">No templates here yet.</p>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
      <SiteFooter brand={brand} email={data.settings?.support_email ?? null} />
    </div>
  );
}
