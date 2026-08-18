import { Link } from "@tanstack/react-router";

export function SiteHeader({ brand = "PaperBuild" }: { brand?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" className="font-display text-lg font-bold tracking-tight">
          {brand}
        </Link>
        <nav className="flex items-center gap-1 text-sm font-medium">
          <Link to="/" className="rounded-md px-3 py-2 hover:bg-secondary">
            Home
          </Link>
          <Link to="/shop" className="rounded-md px-3 py-2 hover:bg-secondary">
            Shop
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ brand = "PaperBuild", email }: { brand?: string; email?: string | null }) {
  return (
    <footer className="mt-20 border-t border-border/70 py-10 text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 sm:flex-row sm:items-center sm:justify-between">
        <span>
          © {new Date().getFullYear()} {brand}
        </span>
        {email ? <a href={`mailto:${email}`} className="hover:text-foreground">{email}</a> : null}
      </div>
    </footer>
  );
}
