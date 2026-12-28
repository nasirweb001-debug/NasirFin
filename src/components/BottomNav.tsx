"use client";

import Link from "next/link";
import { Home, Wallet, Clock, HandCoins, FileSpreadsheet } from "lucide-react";

export type NavActiveKey = "home" | "loans" | "closed" | "salary" | "udhar" | "excel";

interface Props {
  active: NavActiveKey;
  onHomeTabChange?: (tab: "home" | "loans" | "closed" | "excel") => void;
}

export default function BottomNav({ active, onHomeTabChange }: Props) {
  const isLoansActive = active === "loans" || active === "closed";

  function renderHomeTabLink(
    tab: "home" | "loans" | "excel",
    label: string,
    Icon: typeof Home,
    isActive: boolean
  ) {
    if (onHomeTabChange) {
      return (
        <button
          key={tab}
          type="button"
          onClick={() => onHomeTabChange(tab)}
          className={`flex flex-col items-center gap-0.5 ${isActive ? "active" : ""}`}
        >
          <Icon className="w-4 h-4" strokeWidth={isActive ? 2.2 : 1.8} />
          <span>{label}</span>
        </button>
      );
    }

    return (
      <Link
        key={tab}
        href={tab === "home" ? "/" : `/?tab=${tab}`}
        className={`flex flex-col items-center gap-0.5 ${isActive ? "active" : ""}`}
      >
        <Icon className="w-4 h-4" strokeWidth={isActive ? 2.2 : 1.8} />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <nav className="fin-bottom-nav" aria-label="Main Navigation">
      {renderHomeTabLink("home", "Home", Home, active === "home")}
      {renderHomeTabLink("loans", "Loans", Wallet, isLoansActive)}
      <Link
        href="/attendance"
        className={`flex flex-col items-center gap-0.5 ${active === "salary" ? "active" : ""}`}
      >
        <Clock className="w-4 h-4" strokeWidth={active === "salary" ? 2.2 : 1.8} />
        <span>Salary</span>
      </Link>
      <Link
        href="/udhar"
        className={`flex flex-col items-center gap-0.5 ${active === "udhar" ? "active" : ""}`}
      >
        <HandCoins className="w-4 h-4" strokeWidth={active === "udhar" ? 2.2 : 1.8} />
        <span>Udhar</span>
      </Link>
      {renderHomeTabLink("excel", "Excel", FileSpreadsheet, active === "excel")}
    </nav>
  );
}
