import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";

export type StoreProduct = {
  id: string;
  name: string;
  description: string;
  price: number;
  is_free: boolean;
  thumbnail_url: string | null;
  difficulty: string;
  build_time: string;
  featured: boolean;
  created_at: string;
};

export function priceLabel(p: { is_free: boolean; price: number }) {
  return p.is_free ? "Free" : `₹${Number(p.price).toFixed(0)}`;
}

export function ProductCard({ product }: { product: StoreProduct }) {
  return (
    <Link
      to="/product/$id"
      params={{ id: product.id }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="aspect-4/3 w-full overflow-hidden bg-secondary">
        {product.thumbnail_url ? (
          <img
            src={product.thumbnail_url}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
            No image
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <Badge variant={product.is_free ? "secondary" : "default"}>
            {product.is_free ? "FREE" : "PAID"}
          </Badge>
          <span className="text-sm font-semibold">{priceLabel(product)}</span>
        </div>
        <h3 className="font-display text-base font-semibold leading-tight">{product.name}</h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{product.description}</p>
        <span className="mt-auto pt-2 text-sm font-medium text-primary">View product →</span>
      </div>
    </Link>
  );
}
