import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-stone-200/80 bg-stone-50/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="text-sm font-semibold tracking-[0.2em] text-forest">
          WEEKTABLE
        </Link>
        <nav className="flex items-center gap-4 text-sm text-stone-600">
          <Link href="/pricing" className="hover:text-stone-900">
            Pricing
          </Link>
          <Link href="/dashboard" className="hover:text-stone-900">
            App
          </Link>
          <Link
            href="/login"
            className="rounded-full bg-forest px-3 py-1.5 text-stone-50 transition-colors hover:bg-forest-deep"
          >
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}
