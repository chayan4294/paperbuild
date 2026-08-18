import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  adminOverview,
  saveProduct,
  deleteProduct,
  togglePublish,
  saveSettings,
  createUploadUrl,
} from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin — PaperBuild" },
      { name: "description", content: "PaperBuild admin dashboard." },
      { property: "og:title", content: "Admin — PaperBuild" },
      { property: "og:description", content: "PaperBuild admin dashboard." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
  errorComponent: () => <p className="p-10 text-center">Something went wrong.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Not found.</p>,
});

type ProductRow = {
  id: string;
  name: string;
  description: string;
  price: number;
  is_free: boolean;
  thumbnail_url: string | null;
  pdf_path: string | null;
  difficulty: string;
  build_time: string;
  published: boolean;
  featured: boolean;
};

const emptyProduct = {
  name: "",
  description: "",
  price: 0,
  is_free: true,
  thumbnail_url: null as string | null,
  pdf_path: null as string | null,
  difficulty: "Easy",
  build_time: "30 min",
  published: false,
  featured: false,
};

function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!ready) return <Shell>Loading…</Shell>;
  if (!session) return <LoginForm />;
  return <Dashboard />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-6 text-muted-foreground">{children}</div>;
}

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) toast.error(error.message);
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <form onSubmit={signIn} className="w-full max-w-sm space-y-4 rounded-2xl border border-border p-8">
        <h1 className="font-display text-2xl font-bold">Admin login</h1>
        <div>
          <Label htmlFor="e">Email</Label>
          <Input id="e" type="email" required value={email} onChange={(ev) => setEmail(ev.target.value)} />
        </div>
        <div>
          <Label htmlFor="p">Password</Label>
          <Input
            id="p"
            type="password"
            required
            value={password}
            onChange={(ev) => setPassword(ev.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
        <Link to="/" className="block text-center text-sm text-muted-foreground hover:underline">
          Back to site
        </Link>
      </form>
    </div>
  );
}

async function uploadFile(bucket: "product-images" | "product-pdfs", file: File) {
  const { path, token } = await createUploadUrl({ data: { bucket, filename: file.name } });
  const { error } = await supabase.storage.from(bucket).uploadToSignedUrl(path, token, file);
  if (error) throw new Error(error.message);
  return { path };
}

function Dashboard() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => adminOverview(),
    retry: false,
  });
  const [editing, setEditing] = useState<(typeof emptyProduct & { id?: string }) | null>(null);
  const [uploading, setUploading] = useState(false);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
  }

  if (isLoading) return <Shell>Loading dashboard…</Shell>;
  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="font-display text-3xl font-bold">Access Denied</h1>
        <p className="text-muted-foreground">This account is not authorised to use the admin dashboard.</p>
        <div className="flex gap-3">
          <Button onClick={signOut} variant="outline">
            Sign out
          </Button>
          <Button asChild>
            <Link to="/">Go to homepage</Link>
          </Button>
        </div>
      </div>
    );
  }

  const stats = data!.stats;
  const products = (data!.products ?? []) as ProductRow[];
  const settings = data!.settings;

  async function persist(form: typeof emptyProduct & { id?: string }) {
    try {
      await saveProduct({ data: { ...form, price: Number(form.price) } });
      toast.success("Saved");
      setEditing(null);
      qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  return (
    <div className="min-h-screen bg-secondary/40">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <span className="font-display text-lg font-bold">PaperBuild Admin</span>
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/">View site</Link>
            </Button>
            <Button onClick={signOut} variant="outline" size="sm">
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Total Products" value={String(stats.productCount)} />
          <Stat label="Total Orders" value={String(stats.orderCount)} />
          <Stat label="Total Revenue" value={`₹${stats.revenue.toFixed(2)}`} />
        </div>

        <Tabs defaultValue="products" className="mt-8">
          <TabsList>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="products" className="space-y-4">
            <Button onClick={() => setEditing({ ...emptyProduct })}>Add product</Button>

            {editing && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  persist(editing);
                }}
                className="grid gap-4 rounded-xl border border-border bg-background p-5 sm:grid-cols-2"
              >
                <div className="sm:col-span-2">
                  <Label>Name</Label>
                  <Input
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Description</Label>
                  <Textarea
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Difficulty</Label>
                  <Input
                    value={editing.difficulty}
                    onChange={(e) => setEditing({ ...editing, difficulty: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Build time</Label>
                  <Input
                    value={editing.build_time}
                    onChange={(e) => setEditing({ ...editing, build_time: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={editing.is_free}
                    onCheckedChange={(v) => setEditing({ ...editing, is_free: v })}
                  />
                  <Label>Free product</Label>
                </div>
                <div>
                  <Label>Price (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    step="1"
                    disabled={editing.is_free}
                    value={editing.price}
                    onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>Thumbnail</Label>
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      try {
                        const up = await uploadFile("product-images", file);
                        setEditing((p) => (p ? { ...p, thumbnail_url: up.path } : p));
                        toast.success("Image uploaded");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Upload failed");
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                  {editing.thumbnail_url && <p className="mt-1 text-xs text-muted-foreground">Uploaded ✓</p>}
                </div>
                <div>
                  <Label>PDF file</Label>
                  <Input
                    type="file"
                    accept="application/pdf"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      try {
                        const { path } = await uploadFile("product-pdfs", file);
                        setEditing((p) => (p ? { ...p, pdf_path: path } : p));
                        toast.success("PDF uploaded");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Upload failed");
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                  {editing.pdf_path && <p className="mt-1 text-xs text-muted-foreground">Uploaded ✓</p>}
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={editing.published}
                    onCheckedChange={(v) => setEditing({ ...editing, published: v })}
                  />
                  <Label>Published</Label>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={editing.featured}
                    onCheckedChange={(v) => setEditing({ ...editing, featured: v })}
                  />
                  <Label>Featured</Label>
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" disabled={uploading}>
                    {uploading ? "Uploading…" : "Save product"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            <div className="divide-y divide-border rounded-xl border border-border bg-background">
              {products.length === 0 && <p className="p-5 text-muted-foreground">No products yet.</p>}
              {products.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-40 flex-1">
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.is_free ? "Free" : `₹${Number(p.price).toFixed(0)}`} · {p.difficulty} · {p.build_time}
                    </p>
                  </div>
                  {p.featured && <Badge variant="secondary">Featured</Badge>}
                  <Badge variant={p.published ? "default" : "outline"}>
                    {p.published ? "Published" : "Draft"}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await togglePublish({ data: { id: p.id, published: !p.published } });
                      qc.invalidateQueries();
                    }}
                  >
                    {p.published ? "Unpublish" : "Publish"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEditing({
                        id: p.id,
                        name: p.name,
                        description: p.description,
                        price: Number(p.price),
                        is_free: p.is_free,
                        thumbnail_url: p.thumbnail_url,
                        pdf_path: p.pdf_path,
                        difficulty: p.difficulty,
                        build_time: p.build_time,
                        published: p.published,
                        featured: p.featured,
                      })
                    }
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={async () => {
                      if (!confirm(`Delete "${p.name}"?`)) return;
                      await deleteProduct({ data: { id: p.id } });
                      qc.invalidateQueries();
                    }}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="orders">
            <div className="divide-y divide-border rounded-xl border border-border bg-background">
              {data!.orders.length === 0 && <p className="p-5 text-muted-foreground">No orders yet.</p>}
              {data!.orders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <span className="min-w-48 flex-1">{o.customers?.email ?? "—"}</span>
                  <span className="min-w-40 flex-1">{o.products?.name ?? "—"}</span>
                  <span>₹{Number(o.amount).toFixed(2)}</span>
                  <Badge variant={o.payment_status === "paid" ? "default" : "outline"}>
                    {o.payment_status}
                  </Badge>
                  <span className="text-muted-foreground">
                    {new Date(o.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="settings">
            <SettingsForm
              initial={{
                brand_name: settings?.brand_name ?? "PaperBuild",
                support_email: settings?.support_email ?? "",
                razorpay_key_id: settings?.razorpay_key_id ?? "",
              }}
              hasSecret={!!data?.hasRazorpaySecret}
              onSaved={() => qc.invalidateQueries()}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function SettingsForm({
  initial,
  hasSecret,
  onSaved,
}: {
  initial: { brand_name: string; support_email: string; razorpay_key_id: string };
  hasSecret: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await saveSettings({ data: { ...form, razorpay_key_secret: secret } });
          setSecret("");
          toast.success("Settings saved");
          onSaved();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Save failed");
        } finally {
          setBusy(false);
        }
      }}
      className="max-w-md space-y-4 rounded-xl border border-border bg-background p-5"
    >
      <div>
        <Label>Brand name</Label>
        <Input value={form.brand_name} onChange={(e) => setForm({ ...form, brand_name: e.target.value })} />
      </div>
      <div>
        <Label>Support email</Label>
        <Input
          type="email"
          value={form.support_email}
          onChange={(e) => setForm({ ...form, support_email: e.target.value })}
        />
      </div>
      <div>
        <Label>Razorpay Key ID</Label>
        <Input
          value={form.razorpay_key_id}
          onChange={(e) => setForm({ ...form, razorpay_key_id: e.target.value })}
          placeholder="rzp_live_xxxxxxxx"
        />
      </div>
      <div>
        <Label>Razorpay Key Secret</Label>
        <Input
          type="password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder={hasSecret ? "Saved — leave blank to keep it" : "Paste your Key Secret"}
          autoComplete="new-password"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          {hasSecret ? "A key secret is saved." : "No key secret saved yet — paid checkout is disabled."}{" "}
          It is write-only: stored securely and never shown again.
        </p>
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
    </div>
  );
}
