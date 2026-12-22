"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Deals", activeClass: "bg-indigo-100 text-indigo-800" },
  { href: "/investors", label: "Investors", activeClass: "bg-rose-100 text-rose-800" },
  { href: "/pending", label: "Pending", activeClass: "bg-amber-100 text-amber-800" },
  { href: "/sectors", label: "Sectors", activeClass: "bg-emerald-100 text-emerald-800" },
];

export default function NavBar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-base font-bold tracking-tight text-stone-900"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 via-purple-400 to-rose-400 text-xs font-bold text-white shadow-sm transition-transform group-hover:scale-105">
            J
          </span>
          <span>Janus</span>
        </Link>

        <nav className="flex items-center gap-1.5 text-sm">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/" || pathname.startsWith("/decks/")
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-1.5 font-medium transition-all ${
                  active
                    ? `${item.activeClass} shadow-xs`
                    : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
