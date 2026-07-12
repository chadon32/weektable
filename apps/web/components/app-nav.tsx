"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  {
    href: "/dashboard",
    label: "Home",
    isActive: (p: string) => p.startsWith("/dashboard"),
  },
  {
    href: "/plans/latest",
    label: "Plan",
    isActive: (p: string) => p.startsWith("/plans") && !p.endsWith("/list"),
  },
  {
    href: "/plans/latest/list",
    label: "List",
    isActive: (p: string) => p.startsWith("/plans") && p.endsWith("/list"),
  },
  {
    href: "/pantry",
    label: "Pantry",
    isActive: (p: string) => p.startsWith("/pantry"),
  },
  {
    href: "/account",
    label: "Account",
    isActive: (p: string) => p.startsWith("/account"),
  },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur md:static md:border-0 md:bg-transparent">
      <div className="mx-auto flex max-w-6xl items-center justify-around gap-1 px-2 py-2 md:justify-end md:py-0">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "rounded-full px-3 py-2 text-sm font-medium",
              l.isActive(pathname)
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
