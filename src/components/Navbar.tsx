"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/loans", label: "Loans" },
  { href: "/closed", label: "Closed" },
  { href: "/udhar", label: "Udhar" },
  { href: "/excel", label: "Excel" },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 rounded-full bg-white/85 p-1 shadow-sm border border-slate-200/80 backdrop-blur-md">
      {navItems.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-full px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm transition whitespace-nowrap ${
              isActive
                ? "bg-white text-slate-900 shadow-sm font-semibold"
                : "text-slate-600 hover:text-slate-900 font-medium"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
