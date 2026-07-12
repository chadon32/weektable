"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Me {
  email: string;
  tier: string;
  onboarding: { displayName?: string } | null;
}

export default function AccountPage() {
  const [me, setMe] = useState<Me | null>(null);

  async function load() {
    const res = await fetch("/api/me");
    if (res.ok) setMe(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function setTier(tier: "free" | "pro") {
    await fetch("/api/me/tier", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier }),
    });
    await load();
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <span className="text-xs font-semibold tracking-[0.2em] text-emerald-900">
            WEEKTABLE
          </span>
          <AppNav />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <h1 className="weektable-display text-3xl font-semibold">Account</h1>
        {!me ? (
          <p className="text-stone-400">Loading account…</p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-stone-700">
                <p>
                  {me.onboarding?.displayName ?? "Chef"} · {me.email}
                </p>
                <p>
                  Plan:{" "}
                  <Badge
                    className={
                      me.tier === "pro" ? "bg-emerald-100 text-emerald-900" : ""
                    }
                  >
                    {me.tier.toUpperCase()}
                  </Badge>
                </p>
                <div className="pt-2">
                  {me.tier === "free" ? (
                    <Button onClick={() => setTier("pro")}>Simulate Pro</Button>
                  ) : (
                    <Button variant="outline" onClick={() => setTier("free")}>
                      Back to Free
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  <Link href="/onboarding" className="text-emerald-900 underline">
                    Edit kitchen preferences
                  </Link>
                </p>
                <p>
                  <Link href="/pricing" className="text-emerald-900 underline">
                    Pricing &amp; Pro
                  </Link>
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
