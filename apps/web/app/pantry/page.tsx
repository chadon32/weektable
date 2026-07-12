"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PantryData {
  items: string[];
  cap: number | null;
  tier: string;
}

export default function PantryPage() {
  const [data, setData] = useState<PantryData | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/pantry");
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    const name = draft.trim();
    if (!name) return;
    setError(null);
    const res = await fetch("/api/pantry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Could not add item");
      return;
    }
    setDraft("");
    setData((prev) => (prev ? { ...prev, items: json.items } : prev));
  }

  async function remove(name: string) {
    setError(null);
    const res = await fetch("/api/pantry", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json();
    if (res.ok) {
      setData((prev) => (prev ? { ...prev, items: json.items } : prev));
    }
  }

  const atCap =
    data?.cap != null && data.items.length >= data.cap ? true : false;

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <span className="text-xs font-semibold tracking-[0.2em] text-emerald-900">
            WEEKTABLE
          </span>
          <AppNav />
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div>
          <h1 className="weektable-display text-3xl font-semibold">Pantry</h1>
          <p className="mt-2 text-stone-600">
            Items you have are marked &ldquo;have at home&rdquo; on shopping
            lists and inform your next plan.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              What&apos;s in your kitchen
              {data?.cap != null && (
                <span className="text-xs font-normal text-stone-500">
                  {data.items.length} / {data.cap}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <Input
                placeholder="e.g. olive oil"
                value={draft}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
              />
              <Button type="submit" disabled={!draft.trim() || atCap}>
                Add
              </Button>
            </form>

            {error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {error}{" "}
                <Link href="/pricing" className="font-medium underline">
                  See Pro
                </Link>
              </div>
            )}
            {atCap && !error && (
              <p className="text-sm text-amber-800">
                Pantry is full on Free.{" "}
                <Link href="/pricing" className="font-medium underline">
                  Upgrade to Pro
                </Link>{" "}
                for unlimited items.
              </p>
            )}

            {!data ? (
              <p className="text-sm text-stone-400">Loading pantry…</p>
            ) : data.items.length === 0 ? (
              <p className="text-sm text-stone-500">
                Nothing here yet. Add staples like rice, olive oil, or eggs —
                they&apos;ll be subtracted from your shopping lists.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.items.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-800"
                  >
                    {item}
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      className="ml-1 text-stone-400 hover:text-stone-700"
                      onClick={() => remove(item)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
