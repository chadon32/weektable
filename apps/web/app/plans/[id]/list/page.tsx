"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/skeleton";
import { buildStoreLinks } from "@/lib/deep-links";

interface Item {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  section: string;
  estCents: number;
  checked: boolean;
  haveAtHome: boolean;
}

interface LoadError {
  status: number;
  message: string;
}

const SECTION_ORDER = [
  "produce",
  "dairy",
  "meat",
  "seafood",
  "bakery",
  "frozen",
  "pantry",
  "beverages",
  "other",
];

function ListHeader({ id }: { id: string }) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
        <Link href={`/plans/${id}`} className="text-sm text-stone-600 hover:text-stone-900">
          ← Plan
        </Link>
        <AppNav />
      </div>
    </header>
  );
}

export default function ShoppingListPage() {
  const params = useParams();
  const id = params.id as string;
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadError | null>(null);

  async function load() {
    try {
      const res = await fetch(`/api/plans/${id}/list`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError({
          status: res.status,
          message: data.error ?? "This shopping list couldn't be loaded.",
        });
        return;
      }
      setLoadError(null);
      setItems(data.items);
    } catch {
      setLoadError({ status: 0, message: "Network error. Please try again." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  async function patch(itemId: string, body: Partial<Item>) {
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, ...body } : i)),
    );
    await fetch(`/api/plans/${id}/list`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId,
        checked: body.checked,
        haveAtHome: body.haveAtHome,
      }),
    });
  }

  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of items) {
      const list = map.get(item.section) ?? [];
      list.push(item);
      map.set(item.section, list);
    }
    return SECTION_ORDER.filter((s) => map.has(s)).map((s) => ({
      section: s,
      items: map.get(s)!,
    }));
  }, [items]);

  const total = items
    .filter((i) => !i.haveAtHome && !i.checked)
    .reduce((sum, i) => sum + (i.estCents || 0), 0);

  const firstShop = items.find((i) => !i.checked && !i.haveAtHome)?.name ?? "groceries";
  const links = buildStoreLinks(firstShop);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
        <ListHeader id={id} />
        <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
          <p role="status" className="sr-only">
            Loading your shopping list…
          </p>
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        </main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
        <ListHeader id={id} />
        <main className="mx-auto flex max-w-3xl justify-center px-4 py-16">
          <Card className="max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              {loadError.status === 403 && (
                <span aria-hidden className="text-3xl">
                  🔒
                </span>
              )}
              <h1 className="weektable-display text-xl font-semibold text-stone-900">
                This shopping list isn&apos;t available
              </h1>
              <p className="text-sm text-stone-600">{loadError.message}</p>
              {loadError.status === 403 && (
                <Link href="/pricing" className="mt-2">
                  <Button>Upgrade to Pro</Button>
                </Link>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <ListHeader id={id} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div>
          <h1 className="weektable-display text-3xl font-semibold">Shopping list</h1>
          <p className="mt-2 text-stone-600">
            Est. remaining:{" "}
            <span className="font-semibold text-stone-900">
              ${(total / 100).toFixed(2)}
            </span>{" "}
            <span className="text-xs text-stone-400">(estimates only)</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href={links.walmart} target="_blank" rel="noreferrer">
            <Button variant="outline">Shop at Walmart</Button>
          </a>
          <a href={links.amazon} target="_blank" rel="noreferrer">
            <Button variant="outline">Shop at Amazon</Button>
          </a>
          <a href={links.instacart} target="_blank" rel="noreferrer">
            <Button variant="outline">Shop with Instacart</Button>
          </a>
        </div>

        {grouped.map((g) => (
          <Card key={g.section}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base capitalize">
                {g.section}
                <span className="text-xs font-semibold normal-case tracking-normal text-terracotta">
                  {g.items.length} items
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {g.items.map((item) => {
                const itemLinks = buildStoreLinks(item.name);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 border-b border-stone-100 pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={item.checked}
                        onChange={(e) =>
                          patch(item.id, { checked: e.target.checked })
                        }
                      />
                      <span>
                        <span
                          className={`wt-checkable ${
                            item.checked
                              ? "wt-checkable-done text-stone-400"
                              : "font-medium text-stone-900"
                          }`}
                        >
                          {item.name}
                        </span>
                        <span className="block text-xs text-stone-500">
                          {item.quantity} {item.unit}
                          {item.estCents
                            ? ` · ~$${(item.estCents / 100).toFixed(2)}`
                            : ""}
                          {item.haveAtHome ? " · have at home" : ""}
                        </span>
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-1 pl-7 sm:pl-0">
                      <button
                        type="button"
                        className="rounded-lg border px-2 py-1 text-xs text-stone-600 hover:bg-stone-50"
                        onClick={() =>
                          patch(item.id, { haveAtHome: !item.haveAtHome })
                        }
                      >
                        {item.haveAtHome ? "Need to buy" : "I have this"}
                      </button>
                      <a
                        className="rounded-lg border px-2 py-1 text-xs text-stone-600 hover:bg-stone-50"
                        href={itemLinks.walmart}
                        target="_blank"
                        rel="noreferrer"
                      >
                        W
                      </a>
                      <a
                        className="rounded-lg border px-2 py-1 text-xs text-stone-600 hover:bg-stone-50"
                        href={itemLinks.amazon}
                        target="_blank"
                        rel="noreferrer"
                      >
                        A
                      </a>
                      <a
                        className="rounded-lg border px-2 py-1 text-xs text-stone-600 hover:bg-stone-50"
                        href={itemLinks.instacart}
                        target="_blank"
                        rel="noreferrer"
                      >
                        I
                      </a>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </main>
    </div>
  );
}
