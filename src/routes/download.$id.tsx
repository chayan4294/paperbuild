import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getDownloadLink } from "@/lib/store.functions";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/download/$id")({
  head: () => ({
    meta: [
      { title: "Your download — PaperBuild" },
      { name: "description", content: "Download your PaperBuild papercraft PDF template." },
      { property: "og:title", content: "Your download — PaperBuild" },
      { property: "og:description", content: "Download your PaperBuild papercraft PDF template." },
    ],
  }),
  component: DownloadPage,
  errorComponent: () => <p className="p-10 text-center">Could not load this download.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Download not found.</p>,
});

function DownloadPage() {
  const { id } = Route.useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["download", id],
    queryFn: () => getDownloadLink({ data: { id } }),
    retry: false,
  });

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        {isLoading ? (
          <p className="text-muted-foreground">Preparing your download…</p>
        ) : error ? (
          <>
            <h1 className="font-display text-2xl font-bold">Download unavailable</h1>
            <p className="mt-3 text-muted-foreground">
              {error instanceof Error ? error.message : "Something went wrong."}
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-3xl font-bold tracking-tight">You&apos;re all set!</h1>
            <p className="mt-3 text-muted-foreground">{data?.name} is ready to download.</p>
            <Button asChild size="lg" className="mt-8">
              <a href={data?.url} rel="noopener">
                Download PDF
              </a>
            </Button>
            <p className="mt-4 text-xs text-muted-foreground">This link expires in 10 minutes.</p>
          </>
        )}
        <div className="mt-10">
          <Link to="/shop" search={{ filter: "all" }} className="text-sm text-primary hover:underline">
            ← Back to shop
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
