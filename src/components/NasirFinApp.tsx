"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Download,
  Upload,
  Lock,
  FileDown,
  ChevronRight,
  Bike,
  Smartphone,
  CreditCard,
  Landmark,
  CheckCircle2,
} from "lucide-react";
import type { Lang, LoanWithInstallments, Installment } from "@/lib/types";
import { getT } from "@/lib/i18n";
import { formatINR, formatShortDate, formatMonthLabel, addMonthsToDateStr, getLocalTodayIso } from "@/lib/format";
import { downloadAllLoansPdf } from "@/lib/pdf";
import PinLockScreen from "./PinLockScreen";
import NewLoanModal from "./NewLoanModal";
import LoanDetailsModal from "./LoanDetailsModal";
import BottomNav from "./BottomNav";

type TabKey = "home" | "loans" | "closed" | "excel";

interface FlattenedInstallment extends Installment {
  loan_title: string;
  group_tag: string;
}

function LoanIcon({ title }: { title: string }) {
  const s = title.toLowerCase();
  if (s.includes("bike") || s.includes("ktm") || s.includes("car") || s.includes("activa")) {
    return <Bike className="h-5 w-5" />;
  }
  if (s.includes("mobile") || s.includes("phone") || s.includes("oneplus") || s.includes("realme") || s.includes("x100")) {
    return <Smartphone className="h-5 w-5" />;
  }
  if (s.includes("slice") || s.includes("card") || s.includes("credit")) {
    return <CreditCard className="h-5 w-5" />;
  }
  return <Landmark className="h-5 w-5" />;
}

export default function NasirFinApp() {
  const [authState, setAuthState] = useState<"checking" | "locked" | "open">("checking");
  const [lang, setLang] = useState<Lang>("hi");
  const [tab, setTab] = useState<TabKey>("home");
  const [loans, setLoans] = useState<LoanWithInstallments[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [groupFilter, setGroupFilter] = useState("All");
  const [detailsLoanId, setDetailsLoanId] = useState<string | null>(null);
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [todayIso, setTodayIso] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const t = getT(lang);

  useEffect(() => {
    const iso = getLocalTodayIso();
    setTodayIso(iso);
    setSelectedMonth(iso.slice(0, 7));

    try {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get("tab");
      if (urlTab === "loans" || urlTab === "closed" || urlTab === "excel" || urlTab === "home") {
        setTab(urlTab);
      }
      const savedLang = localStorage.getItem("nasirfin_lang");
      if (savedLang === "en" || savedLang === "hi") setLang(savedLang);
    } catch {
      // ignore
    }

    void checkAuth();
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  function toggleLang() {
    const next: Lang = lang === "en" ? "hi" : "en";
    setLang(next);
    try {
      localStorage.setItem("nasirfin_lang", next);
    } catch {
      // ignore
    }
  }

  async function checkAuth() {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      if (data.authenticated) {
        setAuthState("open");
        await fetchLoans();
      } else {
        setAuthState("locked");
      }
    } catch {
      setAuthState("locked");
    }
  }

  async function fetchLoans() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/loans", { cache: "no-store" });
      if (res.status === 401) {
        setAuthState("locked");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load loans");
      setLoans(data.loans ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load error");
    } finally {
      setLoading(false);
    }
  }

  async function handleTogglePaid(emi: Installment) {
    setBusyId(emi.id);
    try {
      const targetPaid = !emi.is_paid;
      const chosenDate = targetPaid
        ? todayIso && emi.due_date < todayIso
          ? emi.due_date
          : todayIso || emi.due_date
        : null;

      const res = await fetch(`/api/installments/${emi.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_paid: targetPaid, paid_date: chosenDate }),
      });
      if (!res.ok) throw new Error("Update failed");
      await fetchLoans();
      showToast(targetPaid ? `Paid (${formatShortDate(chosenDate)})` : "Marked Pending");
    } catch {
      showToast("Failed to update EMI");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteLoan(id: string) {
    if (!window.confirm(t.confirmDelete)) return;
    try {
      const res = await fetch(`/api/loans/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      await fetchLoans();
      showToast("Loan deleted");
    } catch {
      showToast("Failed to delete loan");
    }
  }

  async function handleLoanStatus(id: string, status: "Active" | "Closed") {
    try {
      const res = await fetch(`/api/loans/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Update failed");
      await fetchLoans();
      showToast(status === "Closed" ? "Loan closed" : "Loan reopened");
    } catch {
      showToast("Failed to update status");
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/excel/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      await fetchLoans();
      showToast(`Imported ${data.importedLoans} loans (${data.importedEmis} EMIs)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthState("locked");
    setLoans([]);
  }

  const groupTags = useMemo(() => {
    const set = new Set<string>();
    loans.forEach((l) => set.add(l.group_tag || "Personal"));
    return ["All", ...Array.from(set)];
  }, [loans]);

  const allInstallments = useMemo<FlattenedInstallment[]>(() => {
    const out: FlattenedInstallment[] = [];
    for (const loan of loans) {
      for (const emi of loan.installments ?? []) {
        out.push({
          ...emi,
          loan_title: loan.title,
          group_tag: loan.group_tag,
        });
      }
    }
    return out.sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [loans]);

  const activeLoans = useMemo(() => loans.filter((l) => l.status === "Active"), [loans]);

  const filteredActiveLoans = useMemo(
    () => activeLoans.filter((l) => groupFilter === "All" || l.group_tag === groupFilter),
    [activeLoans, groupFilter]
  );

  const closedLoans = useMemo(() => loans.filter((l) => l.status === "Closed"), [loans]);

  const portfolioStats = useMemo(() => {
    const total = activeLoans.reduce((s, l) => s + l.total_amount, 0);
    const paid = activeLoans.reduce((s, l) => s + l.paid_amount, 0);
    const remaining = activeLoans.reduce((s, l) => s + l.pending_amount, 0);
    const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
    return { total, paid, remaining, pct };
  }, [activeLoans]);

  const monthInstallments = useMemo(() => {
    if (!selectedMonth) return [];
    return allInstallments.filter((e) => e.due_date.startsWith(selectedMonth));
  }, [allInstallments, selectedMonth]);

  const monthStats = useMemo(() => {
    const payable = monthInstallments.reduce((s, e) => s + e.amount, 0);
    const paid = monthInstallments.filter((e) => e.is_paid).reduce((s, e) => s + e.amount, 0);
    return { payable, paid, pending: payable - paid };
  }, [monthInstallments]);

  const overdueList = useMemo(() => {
    if (!todayIso) return [];
    return allInstallments.filter((e) => !e.is_paid && e.due_date < todayIso);
  }, [allInstallments, todayIso]);

  const forecast6m = useMemo(() => {
    if (!selectedMonth) return [];
    const base = `${selectedMonth}-01`;
    const items = Array.from({ length: 6 }, (_, i) => {
      const ym = addMonthsToDateStr(base, i).slice(0, 7);
      const total = allInstallments
        .filter((e) => e.due_date.startsWith(ym))
        .reduce((s, e) => s + e.amount, 0);
      const shortMonth = formatMonthLabel(ym).split(" ")[0];
      return { ym, label: shortMonth, total, isCurrent: i === 0 };
    });
    const max = Math.max(...items.map((x) => x.total), 1);
    return items.map((x) => ({
      ...x,
      heightPct: x.total > 0 ? Math.max(12, Math.round((x.total / max) * 100)) : 5,
    }));
  }, [allInstallments, selectedMonth]);

  const closedTotalAmount = useMemo(
    () => closedLoans.reduce((s, l) => s + l.total_amount, 0),
    [closedLoans]
  );

  const detailsLoan = useMemo(
    () => (detailsLoanId ? loans.find((l) => l.id === detailsLoanId) ?? null : null),
    [loans, detailsLoanId]
  );

  if (authState === "checking") {
    return (
      <div className="min-h-dvh p-4 sm:p-8 max-w-4xl mx-auto space-y-4">
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-44 rounded-[26px]" />
        <div className="skeleton h-32 rounded-2xl" />
      </div>
    );
  }

  if (authState === "locked") {
    return (
      <PinLockScreen
        lang={lang}
        onToggleLang={toggleLang}
        onUnlocked={() => {
          setAuthState("open");
          void fetchLoans();
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh pb-28">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 fin-header px-4 py-3">
        <div className="mx-auto max-w-4xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#FBF8F1] to-[#EADBC0] border border-[#CEBFA9] text-[#5A2F1F] flex items-center justify-center text-xs font-extrabold tracking-tight shadow-sm">
              NF
            </div>
            <div className="leading-tight">
              <h1 className="font-serif-lux text-base font-semibold tracking-tight text-[#2B1A10]">{t.appName}</h1>
              <p className="text-[11px] font-medium text-[#6E5D4F]">Private Finance Ledger</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 rounded-full bg-[#EAE1D5] p-1">
            {(
              [
                ["home", t.tabHome],
                ["loans", t.tabLoans],
                ["closed", t.tabClosed],
                ["excel", t.tabExcel],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  tab === k
                    ? "bg-[#FFFAF2] text-[#2B1A10] shadow-sm"
                    : "text-[#6E5D4F] hover:text-[#2B1A10]"
                }`}
              >
                {label}
              </button>
            ))}
            <Link
              href="/attendance"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#6E5D4F] hover:text-[#2B1A10] transition"
            >
              Salary
            </Link>
            <Link
              href="/udhar"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#6E5D4F] hover:text-[#2B1A10] transition"
            >
              Udhar
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="fin-pill px-2.5 py-1.5 rounded-full text-[11px] font-semibold"
            >
              {lang === "en" ? "EN" : "HI"}
            </button>
            <button
              type="button"
              onClick={() => setNewLoanOpen(true)}
              className="inline-flex items-center gap-1 rounded-full fin-btn-primary px-3.5 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.newLoan}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4 space-y-5">
        {error && (
          <div className="rounded-2xl border border-[#E6C9C3] bg-[#F7E9E6] px-4 py-3 text-xs font-semibold text-[#9F2B2B]">
            {error}
          </div>
        )}

        {/* ── HOME TAB ───────────────────────────────────────────────────── */}
        {tab === "home" && (
          <div className="space-y-5">
            {/* Warm Champagne Hero Balance Card */}
            <section className="fin-hero p-6 sm:p-7 text-[#2B1A10]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A7020]">
                    Total Active Debt
                  </p>
                  <p className="tabular font-serif-lux mt-1.5 text-3xl sm:text-4xl font-semibold tracking-tight text-[#2B1A10]">
                    {formatINR(portfolioStats.remaining)}
                  </p>
                </div>
                <span className="rounded-full bg-[#FFFAF2]/85 px-3 py-1 text-[11px] font-semibold text-[#5A2F1F] border border-[#CEBFA9]">
                  {activeLoans.length} Active
                </span>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-xs text-[#6E5D4F] mb-2">
                  <span>{formatINR(portfolioStats.paid)} paid</span>
                  <span className="tabular font-semibold text-[#166534]">{portfolioStats.pct}% cleared</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#E2D8CB] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#B89768] to-[#5A2F1F] transition-all duration-500"
                    style={{ width: `${portfolioStats.pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#CEBFA9]/70 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-[#FFFAF2]/70 border border-[#E2D8CB] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#6E5D4F]">{t.thisMonth}</p>
                  <p className="tabular mt-0.5 text-sm sm:text-base font-bold text-[#2B1A10]">{formatINR(monthStats.payable)}</p>
                </div>
                <div className="rounded-2xl bg-[#FFFAF2]/70 border border-[#E2D8CB] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#6E5D4F]">{t.paid}</p>
                  <p className="tabular mt-0.5 text-sm sm:text-base font-bold text-[#166534]">
                    {formatINR(monthStats.paid)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFFAF2]/70 border border-[#E2D8CB] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#6E5D4F]">{t.pending}</p>
                  <p className="tabular mt-0.5 text-sm sm:text-base font-bold text-[#B45309]">
                    {formatINR(monthStats.pending)}
                  </p>
                </div>
              </div>
            </section>

            {/* Quick Access Banner to Personal Attendance & Salary */}
            <Link
              href="/attendance"
              className="fin-card fin-card-hover p-4 sm:p-5 flex items-center justify-between gap-3 block"
            >
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A7020]">
                  Personal Salary &amp; Attendance
                </div>
                <p className="text-sm font-semibold text-[#2B1A10] mt-0.5">
                  Daily Punch-In, Calendar &amp; Automatic Salary Calculator
                </p>
              </div>
              <span className="rounded-full fin-btn-primary px-3.5 py-1.5 text-xs font-semibold shrink-0">
                Open →
              </span>
            </Link>

            {/* Overdue Alert Strip */}
            {overdueList.length > 0 && (
              <section className="fin-card p-4 sm:p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#9F2B2B]" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#5A2F1F]">
                      {t.overdue} · {overdueList.length}
                    </h2>
                  </div>
                </div>
                <div className="divide-y divide-[#EDE5D9]">
                  {overdueList.slice(0, 4).map((emi) => (
                    <div key={emi.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2B1A10] truncate">{emi.loan_title}</p>
                        <p className="tabular text-xs text-[#9F2B2B] font-medium">{formatShortDate(emi.due_date)}</p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="tabular text-sm font-bold text-[#2B1A10]">{formatINR(emi.amount)}</span>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => handleTogglePaid(emi)}
                          className="rounded-full fin-btn-primary px-3 py-1.5 text-[11px] font-semibold"
                        >
                          {t.markPaid}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 6-Month EMI Outflow Forecast */}
            <section className="fin-card p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#6E5D4F]">
                  6-Month Cashflow Forecast
                </h2>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="fin-input tabular rounded-full px-3 py-1 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-28 pt-5">
                {forecast6m.map((m) => (
                  <button
                    key={m.ym}
                    type="button"
                    onClick={() => setSelectedMonth(m.ym)}
                    className="flex flex-col items-center gap-1.5 h-full justify-end group"
                  >
                    <span className="tabular text-[10px] font-semibold text-[#6E5D4F] group-hover:text-[#2B1A10]">
                      {m.total > 0 ? `${Math.round(m.total / 1000)}k` : "0"}
                    </span>
                    <div
                      className={`w-full max-w-[38px] rounded-t-lg transition-all duration-300 ${
                        m.isCurrent
                          ? "bg-gradient-to-b from-[#9A7020] to-[#5A2F1F]"
                          : "bg-[#E2D8CB] group-hover:bg-[#CEBFA9]"
                      }`}
                      style={{ height: `${m.heightPct}%` }}
                    />
                    <span
                      className={`text-[11px] font-semibold ${
                        m.isCurrent ? "text-[#2B1A10]" : "text-[#6E5D4F]"
                      }`}
                    >
                      {m.label}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Selected Month Schedule */}
            <section className="fin-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EDE5D9] flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#6E5D4F]">
                  {selectedMonth ? formatMonthLabel(selectedMonth) : t.dueListTitle}
                </h2>
                <span className="tabular text-xs font-semibold text-[#6E5D4F]">
                  {monthInstallments.length} EMIs
                </span>
              </div>

              {loading ? (
                <div className="p-5 space-y-3">
                  <div className="skeleton h-10 rounded-xl" />
                  <div className="skeleton h-10 rounded-xl" />
                </div>
              ) : monthInstallments.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[#6E5D4F]">{t.noDueThisMonth}</p>
              ) : (
                <div className="divide-y divide-[#EDE5D9]">
                  {monthInstallments.map((emi) => (
                    <div key={emi.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-[#F0E9DF] text-[#5A2F1F] flex items-center justify-center shrink-0">
                          <LoanIcon title={emi.loan_title} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#2B1A10] truncate">{emi.loan_title}</p>
                          <p className="tabular text-xs text-[#6E5D4F]">
                            #{emi.sr_no} · {formatShortDate(emi.due_date)}
                            {emi.is_paid && emi.paid_date ? ` · ${formatShortDate(emi.paid_date)}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="tabular text-sm font-bold text-[#2B1A10]">{formatINR(emi.amount)}</span>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => handleTogglePaid(emi)}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                            emi.is_paid
                              ? "bg-[#E7F3EB] text-[#166534] border border-[#C6E1CF] hover:opacity-85"
                              : "fin-btn-primary"
                          }`}
                        >
                          {emi.is_paid ? t.paid : t.markPaid}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ── ACTIVE LOANS TAB ───────────────────────────────────────────── */}
        {tab === "loans" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-[#EAE1D5] p-1">
                <button
                  type="button"
                  onClick={() => setTab("loans")}
                  className="px-3.5 py-1 rounded-full text-xs font-semibold bg-[#FFFAF2] text-[#2B1A10] shadow-sm"
                >
                  {t.activeLoans} · {activeLoans.length}
                </button>
                <button
                  type="button"
                  onClick={() => setTab("closed")}
                  className="px-3.5 py-1 rounded-full text-xs font-semibold text-[#6E5D4F] hover:text-[#2B1A10]"
                >
                  {t.closedLoans} · {closedLoans.length}
                </button>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {groupTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setGroupFilter(tag)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                      groupFilter === tag ? "fin-pill-active" : "fin-pill"
                    }`}
                  >
                    {tag === "All" ? t.allGroups : tag}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                <div className="skeleton h-28 rounded-2xl" />
                <div className="skeleton h-28 rounded-2xl" />
              </div>
            ) : filteredActiveLoans.length === 0 ? (
              <div className="fin-card p-10 text-center">
                <p className="text-sm text-[#6E5D4F] mb-4">{t.noActiveLoans}</p>
                <button
                  type="button"
                  onClick={() => setNewLoanOpen(true)}
                  className="rounded-full fin-btn-primary px-5 py-2.5 text-xs font-semibold"
                >
                  + {t.newLoan}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredActiveLoans.map((loan) => {
                  const pct =
                    loan.logged_installments > 0
                      ? Math.round((loan.paid_count / loan.logged_installments) * 100)
                      : 0;
                  return (
                    <button
                      key={loan.id}
                      type="button"
                      onClick={() => setDetailsLoanId(loan.id)}
                      className="w-full text-left fin-card fin-card-hover p-5 block"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="h-11 w-11 rounded-2xl bg-[#F0E9DF] text-[#5A2F1F] flex items-center justify-center shrink-0">
                            <LoanIcon title={loan.title} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-bold text-[#2B1A10] truncate">
                              {loan.title}
                            </h3>
                            <p className="text-xs text-[#6E5D4F] truncate mt-0.5">
                              {loan.group_tag}{loan.lender ? ` · ${loan.lender}` : ""} · Next {formatShortDate(loan.next_due_date)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <p className="tabular text-base font-bold text-[#2B1A10]">
                              {formatINR(loan.pending_amount)}
                            </p>
                            <p className="tabular text-[11px] font-medium text-[#6E5D4F]">
                              {loan.paid_count}/{loan.logged_installments} paid
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-[#6E5D4F]" />
                        </div>
                      </div>

                      <div className="mt-4 h-1.5 w-full rounded-full bg-[#EDE5D9] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#9A7020] to-[#5A2F1F] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── CLOSED TAB ─────────────────────────────────────────────────── */}
        {tab === "closed" && (
          <div className="space-y-4">
            <div className="inline-flex rounded-full bg-[#EAE1D5] p-1">
              <button
                type="button"
                onClick={() => setTab("loans")}
                className="px-3.5 py-1 rounded-full text-xs font-semibold text-[#6E5D4F] hover:text-[#2B1A10]"
              >
                {t.activeLoans} · {activeLoans.length}
              </button>
              <button
                type="button"
                onClick={() => setTab("closed")}
                className="px-3.5 py-1 rounded-full text-xs font-semibold bg-[#FFFAF2] text-[#2B1A10] shadow-sm"
              >
                {t.closedLoans} · {closedLoans.length}
              </button>
            </div>

            <div className="fin-hero p-6 text-[#2B1A10] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9A7020]">
                  {t.closedTotal}
                </p>
                <p className="tabular font-serif-lux mt-1 text-3xl font-semibold tracking-tight">
                  {formatINR(closedTotalAmount)}
                </p>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-[#E7F3EB] border border-[#C6E1CF] text-[#166534] flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </div>

            {closedLoans.length === 0 ? (
              <div className="fin-card p-10 text-center text-sm text-[#6E5D4F]">
                {t.noClosedLoans}
              </div>
            ) : (
              <div className="fin-card divide-y divide-[#EDE5D9] overflow-hidden">
                {closedLoans.map((loan) => (
                  <button
                    key={loan.id}
                    type="button"
                    onClick={() => setDetailsLoanId(loan.id)}
                    className="w-full text-left px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FAF6EE] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-[#E7F3EB] text-[#166534] flex items-center justify-center shrink-0">
                        <LoanIcon title={loan.title} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#2B1A10] text-sm truncate">{loan.title}</p>
                        <p className="tabular text-xs text-[#6E5D4F] mt-0.5">
                          {loan.paid_count} EMIs · Closed {formatShortDate(loan.closed_date)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="tabular font-bold text-[#2B1A10] text-sm">
                        {formatINR(loan.total_amount)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#6E5D4F]" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── EXCEL & REPORTS TAB ────────────────────────────────────────── */}
        {tab === "excel" && (
          <div className="space-y-4">
            <div className="fin-card p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#9A7020] mb-1">
                {t.excelTitle}
              </h2>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-[#EDE5D9]">
                <div>
                  <p className="text-sm font-semibold text-[#2B1A10]">{t.allLoansPdf}</p>
                  <p className="text-xs text-[#6E5D4F] mt-0.5">{t.allLoansPdfDesc}</p>
                </div>
                <button
                  type="button"
                  disabled={loans.length === 0}
                  onClick={() => downloadAllLoansPdf(loans)}
                  className="inline-flex items-center justify-center gap-2 rounded-full fin-btn-primary px-4 py-2 text-xs font-semibold shrink-0 disabled:opacity-40"
                >
                  <FileDown className="h-4 w-4" />
                  PDF
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-[#EDE5D9]">
                <div>
                  <p className="text-sm font-semibold text-[#2B1A10]">{t.excelExportBtn}</p>
                  <p className="text-xs text-[#6E5D4F] mt-0.5">{t.excelExportDesc}</p>
                </div>
                <a
                  href="/api/excel/export"
                  className="inline-flex items-center justify-center gap-2 rounded-full fin-btn-outline px-4 py-2 text-xs font-semibold shrink-0"
                >
                  <Download className="h-4 w-4" />
                  .xlsx
                </a>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3">
                <div>
                  <p className="text-sm font-semibold text-[#2B1A10]">{t.excelImportBtn}</p>
                  <p className="text-xs text-[#6E5D4F] mt-0.5">{t.excelImportDesc}</p>
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full fin-btn-outline px-4 py-2 text-xs font-semibold shrink-0 disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    {importing ? t.importing : "Import"}
                  </button>
                </div>
              </div>
            </div>

            <div className="fin-card p-5 space-y-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#9A7020] mb-2">
                {t.settings}
              </h2>
              <div className="flex items-center justify-between py-3 border-b border-[#EDE5D9]">
                <span className="text-sm font-medium text-[#2B1A10]">{t.language}</span>
                <button
                  type="button"
                  onClick={toggleLang}
                  className="fin-pill rounded-full px-3.5 py-1.5 text-xs font-semibold"
                >
                  {lang === "en" ? "English" : "Hinglish"}
                </button>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-sm font-medium text-[#2B1A10]">{t.lockApp}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F7E9E6] border border-[#E6C9C3] px-3.5 py-1.5 text-xs font-semibold text-[#9F2B2B] hover:opacity-85"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {t.lockApp}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#3D271A] px-4 py-2 text-xs font-semibold text-[#FFFAF2] shadow-lg">
          {toast}
        </div>
      )}

      <NewLoanModal
        open={newLoanOpen}
        lang={lang}
        onClose={() => setNewLoanOpen(false)}
        onCreated={() => {
          void fetchLoans();
          showToast("Loan saved");
        }}
      />

      <LoanDetailsModal
        loan={detailsLoan}
        lang={lang}
        onClose={() => setDetailsLoanId(null)}
        onRefresh={fetchLoans}
        onToast={showToast}
        onToggleStatus={handleLoanStatus}
        onDelete={handleDeleteLoan}
      />

      <BottomNav active={tab} onHomeTabChange={setTab} />
    </div>
  );
}
