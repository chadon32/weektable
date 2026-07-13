"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@weektable.app");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function continueDemo(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/demo/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) throw new Error("Could not start session");
      const data = await res.json();
      router.push(data.onboardingComplete ? "/dashboard" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <SiteHeader />
      <main className="mx-auto flex max-w-md flex-col px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Welcome to Weektable</CardTitle>
            <p className="text-sm text-stone-500">
              Demo mode uses a local session — no password needed. Connect
              Supabase later for real accounts.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={continueDemo} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Starting…" : "Continue"}
              </Button>
            </form>
            <p className="mt-3 text-center text-xs text-stone-500">
              Demo session — any email works, nothing is stored.
            </p>
            <p className="mt-4 text-center text-xs text-stone-500">
              <Link href="/" className="underline">
                Back home
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
