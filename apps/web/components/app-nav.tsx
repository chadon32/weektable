"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/dashboard", label: "Home" },
  { href: "/onboarding", label: "Prefs" },
  { href: "/pricing", label: "Pro" },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur md:static md:border-0 md:bg-transparent">
      <div className="mx-auto flex max-w-6xl items-center justify-around gap-2 px-2 py-2 md:justify-end md:py-0">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium",
              pathname.startsWith(l.href)
                ? "bg-emerald-900 text-white"
                : "text-stone-600 hover:bg-stone-100",
            )}
          >
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
