import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getStorefront } from "@/lib/store.functions";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ProductCard, type StoreProduct } from "@/components/product-card";
import { Button } from "@/components/ui/button";

const storefrontQuery = queryOptions({
  queryKey: ["storefront"],
  queryFn: () => getStorefront(),
});

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(storefrontQuery),
  head: () => ({
    meta: [
      { title: "PaperBuild — Printable Papercraft Templates" },
      {
        name: "description",
        content: "Download free and premium printable papercraft PDF templates and start building today.",
      },
      { property: "og:title", content: "PaperBuild — Printable Papercraft Templates" },
      {
        property: "og:description",
        content: "Download free and premium printable papercraft PDF templates and start building today.",
      },
    ],
  }),
  component: Home,
  errorComponent: () => <p className="p-10 text-center">Could not load the store.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Not found.</p>,
});

function Section({ title, products }: { title: string; products: StoreProduct[] }) {
  if (!products.length) return null;
  return (
    <section className="mx-auto mt-16 max-w-6xl px-5">
      <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}

function Home() {
  const { data } = useSuspenseQuery(storefrontQuery);
  const products = (data.products ?? []) as StoreProduct[];
  const brand = data.settings?.brand_name ?? "PaperBuild";

  return (
    <div className="min-h-screen">
      <SiteHeader brand={brand} />
      <main>
        <section className="mx-auto max-w-6xl px-5 pt-20 pb-6 text-center">
          <span className="inline-block rounded-full bg-accent px-4 py-1 text-xs font-semibold uppercase tracking-widest text-accent-foreground">
            Printable papercraft
          </span>
          <h1 className="mx-auto mt-6 max-w-3xl font-display text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            Turn Paper Into Something Amazing.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            Download printable papercraft templates and start building.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/shop" search={{ filter: "free" }}>
                Explore Free Templates
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/shop" search={{ filter: "all" }}>
                Explore Shop
              </Link>
            </Button>
          </div>
        </section>

        {products.length === 0 ? (
          <p className="mx-auto mt-16 max-w-6xl px-5 text-center text-muted-foreground">
            No templates published yet — check back soon.
          </p>
        ) : (
          <>
            <Section title="Featured" products={products.filter((p) => p.featured)} />
            <Section title="Free templates" products={products.filter((p) => p.is_free)} />
            <Section title="Premium templates" products={products.filter((p) => !p.is_free)} />
          </>
        )}
      </main>
      <SiteFooter brand={brand} email={data.settings?.support_email ?? null} />
    </div>
  );
}
