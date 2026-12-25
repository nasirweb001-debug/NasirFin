"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Home,
  Wallet,
  CheckCircle2,
  FileSpreadsheet,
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
} from "lucide-react";
import type { Lang, LoanWithInstallments, Installment } from "@/lib/types";
import { getT } from "@/lib/i18n";
import { formatINR, formatShortDate, formatMonthLabel, addMonthsToDateStr } from "@/lib/format";
import { downloadAllLoansPdf } from "@/lib/pdf";
import PinLockScreen from "./PinLockScreen";
import NewLoanModal from "./NewLoanModal";
import LoanDetailsModal from "./LoanDetailsModal";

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

  // Populated in useEffect to avoid Next.js prerender Date mismatches
  const [todayIso, setTodayIso] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const t = getT(lang);

  useEffect(() => {
    const now = new Date();
    const iso = now.toISOString().split("T")[0];
    setTodayIso(iso);
    setSelectedMonth(iso.slice(0, 7));

    try {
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

  const activeLoans = useMemo(() => {
    return loans.filter((l) => l.status === "Active");
  }, [loans]);

  const filteredActiveLoans = useMemo(() => {
    return activeLoans.filter((l) => groupFilter === "All" || l.group_tag === groupFilter);
  }, [activeLoans, groupFilter]);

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
    return items.map((x) => ({ ...x, heightPct: x.total > 0 ? Math.max(12, Math.round((x.total / max) * 100)) : 4 }));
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
        <div className="skeleton h-44 rounded-[28px]" />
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
    <div className="min-h-dvh pb-28 sm:pb-14">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 px-4 pt-3 pb-2">
        <div className="mx-auto max-w-4xl fin-nav-top liquid-glass rounded-3xl px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl liquid-glass-dark text-slate-900 flex items-center justify-center text-xs font-extrabold tracking-tight">
              NF
            </div>
            <div className="leading-tight">
              <h1 className="text-[15px] font-bold tracking-tight text-[#0b1120]">{t.appName}</h1>
              <p className="text-[10px] font-medium text-slate-500">EMI Ledger</p>
            </div>
          </div>

          <nav className="hidden sm:flex items-center gap-0.5 rounded-full bg-slate-100 p-1">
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
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                  tab === k
                    ? "bg-white text-[#0b1120] shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
            <a href="/udhar" className="px-4 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-900 transition">Udhar</a>
        </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="fin-pill px-2.5 py-1.5 rounded-full text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition"
            >
              {lang === "en" ? "EN" : "HI"}
            </button>
            <button
              type="button"
              onClick={() => setNewLoanOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 active:scale-95 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.newLoan}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-3 space-y-5">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* ── HOME TAB ───────────────────────────────────────────────────── */}
        {tab === "home" && (
          <div className="space-y-5">
            {/* Matte Obsidian Hero Balance Card */}
            <section className="fin-hero rounded-[28px] p-6 sm:p-7 text-slate-900">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-widest text-slate-500">
                    Total Active Debt
                  </p>
                  <p className="tabular mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight">
                    {formatINR(portfolioStats.remaining)}
                  </p>
                </div>
                <span className="rounded-full bg-slate-200/80 px-3 py-1 text-[11px] font-semibold text-slate-700 border border-white/80">
                  {activeLoans.length} Active
                </span>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                  <span>{formatINR(portfolioStats.paid)} paid</span>
                  <span className="tabular font-semibold text-emerald-700">{portfolioStats.pct}% cleared</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                    style={{ width: `${portfolioStats.pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 grid grid-cols-3 gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">{t.thisMonth}</p>
                  <p className="tabular mt-0.5 text-sm sm:text-base font-semibold">{formatINR(monthStats.payable)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">{t.paid}</p>
                  <p className="tabular mt-0.5 text-sm sm:text-base font-semibold text-emerald-700">
                    {formatINR(monthStats.paid)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">{t.pending}</p>
                  <p className="tabular mt-0.5 text-sm sm:text-base font-semibold text-amber-700">
                    {formatINR(monthStats.pending)}
                  </p>
                </div>
              </div>
            </section>

            {/* Overdue Alert Strip (minimal, no loud border-l-4) */}
            {overdueList.length > 0 && (
              <section className="fin-card rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {t.overdue} · {overdueList.length}
                    </h2>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {overdueList.slice(0, 4).map((emi) => (
                    <div key={emi.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0b1120] truncate">{emi.loan_title}</p>
                        <p className="tabular text-xs text-rose-600 font-medium">{formatShortDate(emi.due_date)}</p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="tabular text-sm font-bold text-[#0b1120]">{formatINR(emi.amount)}</span>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => handleTogglePaid(emi)}
                          className="rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 transition"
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
            <section className="fin-card rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    6-Month Cashflow Forecast
                  </h2>
                </div>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="fin-pill tabular rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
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
                    <span className="tabular text-[9px] sm:text-[10px] font-semibold text-slate-500 group-hover:text-slate-900">
                      {m.total > 0 ? `${Math.round(m.total / 1000)}k` : "0"}
                    </span>
                    <div
                      className={`w-full max-w-[38px] rounded-t-lg transition-all duration-300 ${
                        m.isCurrent
                          ? "bg-blue-600"
                          : "bg-slate-200 group-hover:bg-slate-400"
                      }`}
                      style={{ height: `${m.heightPct}%` }}
                    />
                    <span
                      className={`text-[10px] font-semibold ${
                        m.isCurrent ? "text-[#0b1120]" : "text-slate-500"
                      }`}
                    >
                      {m.label}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Selected Month Schedule */}
            <section className="fin-card rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {selectedMonth ? formatMonthLabel(selectedMonth) : t.dueListTitle}
                </h2>
                <span className="tabular text-xs font-semibold text-slate-500">
                  {monthInstallments.length} EMIs
                </span>
              </div>

              {loading ? (
                <div className="p-5 space-y-3">
                  <div className="skeleton h-10 rounded-xl" />
                  <div className="skeleton h-10 rounded-xl" />
                </div>
              ) : monthInstallments.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">{t.noDueThisMonth}</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {monthInstallments.map((emi) => (
                    <div key={emi.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <LoanIcon title={emi.loan_title} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0b1120] truncate">{emi.loan_title}</p>
                          <p className="tabular text-xs text-slate-500">
                            #{emi.sr_no} · {formatShortDate(emi.due_date)}
                            {emi.is_paid && emi.paid_date ? ` · ${formatShortDate(emi.paid_date)}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="tabular text-sm font-bold text-[#0b1120]">{formatINR(emi.amount)}</span>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => handleTogglePaid(emi)}
                          className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                            emi.is_paid
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "liquid-glass-dark text-slate-900 hover:bg-slate-800"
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

        {/* ── ACTIVE LOANS TAB (Calm, Tap-to-Open Cards) ────────────────── */}
        {tab === "loans" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.activeLoans} · {filteredActiveLoans.length}
              </h2>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {groupTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setGroupFilter(tag)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                      groupFilter === tag
                        ? "liquid-glass-dark text-slate-900"
                        : "fin-pill text-slate-600 hover:text-slate-900"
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
              <div className="fin-card rounded-3xl p-10 text-center">
                <p className="text-sm text-slate-500 mb-4">{t.noActiveLoans}</p>
                <button
                  type="button"
                  onClick={() => setNewLoanOpen(true)}
                  className="rounded-full bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white"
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
                      className="w-full text-left fin-card fin-card-hover rounded-2xl p-5 block"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="h-11 w-11 rounded-2xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                            <LoanIcon title={loan.title} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-bold text-[#0b1120] truncate">
                              {loan.title}
                            </h3>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {loan.group_tag}{loan.lender ? ` · ${loan.lender}` : ""} · Next {formatShortDate(loan.next_due_date)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <p className="tabular text-base font-bold text-[#0b1120]">
                              {formatINR(loan.pending_amount)}
                            </p>
                            <p className="tabular text-[11px] font-medium text-slate-500">
                              {loan.paid_count}/{loan.logged_installments} paid
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-600" />
                        </div>
                      </div>

                      <div className="mt-4 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-300"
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
            <div className="fin-hero rounded-[28px] p-6 text-slate-900 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-widest text-slate-500">
                  {t.closedTotal}
                </p>
                <p className="tabular mt-1 text-3xl font-bold tracking-tight">
                  {formatINR(closedTotalAmount)}
                </p>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-slate-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </div>

            {closedLoans.length === 0 ? (
              <div className="fin-card rounded-2xl p-10 text-center text-sm text-slate-500">
                {t.noClosedLoans}
              </div>
            ) : (
              <div className="fin-card rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {closedLoans.map((loan) => (
                  <button
                    key={loan.id}
                    type="button"
                    onClick={() => setDetailsLoanId(loan.id)}
                    className="w-full text-left px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <LoanIcon title={loan.title} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0b1120] text-sm truncate">{loan.title}</p>
                        <p className="tabular text-xs text-slate-500 mt-0.5">
                          {loan.paid_count} EMIs · Closed {formatShortDate(loan.closed_date)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="tabular font-bold text-[#0b1120] text-sm">
                        {formatINR(loan.total_amount)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-600" />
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
            <div className="fin-card rounded-2xl p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                {t.excelTitle}
              </h2>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-[#0b1120]">{t.allLoansPdf}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{t.allLoansPdfDesc}</p>
                </div>
                <button
                  type="button"
                  disabled={loans.length === 0}
                  onClick={() => downloadAllLoansPdf(loans)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shrink-0 hover:bg-slate-800 disabled:opacity-40"
                >
                  <FileDown className="h-4 w-4" />
                  PDF
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-[#0b1120]">{t.excelExportBtn}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{t.excelExportDesc}</p>
                </div>
                <a
                  href="/api/excel/export"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-[#0b1120] shrink-0 hover:bg-slate-200"
                >
                  <Download className="h-4 w-4" />
                  .xlsx
                </a>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3">
                <div>
                  <p className="text-sm font-semibold text-[#0b1120]">{t.excelImportBtn}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{t.excelImportDesc}</p>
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
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-[#0b1120] shrink-0 hover:bg-slate-200 disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    {importing ? t.importing : "Import"}
                  </button>
                </div>
              </div>
            </div>

            <div className="fin-card rounded-2xl p-5 space-y-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                {t.settings}
              </h2>
              <div className="flex items-center justify-between py-3 border-b border-slate-100">
                <span className="text-sm font-medium text-slate-700">{t.language}</span>
                <button
                  type="button"
                  onClick={toggleLang}
                  className="fin-pill rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#0b1120] hover:bg-slate-50"
                >
                  {lang === "en" ? "English" : "Hinglish"}
                </button>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-sm font-medium text-slate-700">{t.lockApp}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {t.lockApp}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar (Mobile / Tablet) */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 fin-nav-bottom px-3 pt-2 pb-4">
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          {(
            [
              ["home", t.tabHome, Home],
              ["loans", t.tabLoans, Wallet],
              ["closed", t.tabClosed, CheckCircle2],
              ["excel", t.tabExcel, FileSpreadsheet],
            ] as const
          ).map(([k, label, Icon]) => {
            const active = tab === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[10px] font-semibold transition ${
                  active ? "text-[#0b1120] bg-slate-100" : "text-slate-500"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
                {label}
              </button>
            );
          })}
              {/* Floating Bottom Pill Navigation */}
    </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-lg">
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
    
      <nav className="fin-bottom-nav">
        <button type="button" onClick={() => setTab("home")} className={`flex flex-col items-center gap-0.5 px-3 py-1.5 ${tab === "home" ? "active" : ""}`}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          <span>Home</span>
        </button>
        <button type="button" onClick={() => setTab("loans")} className={`flex flex-col items-center gap-0.5 px-3 py-1.5 ${tab === "loans" ? "active" : ""}`}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
          <span>Loans</span>
        </button>
        <button type="button" onClick={() => setTab("closed")} className={`flex flex-col items-center gap-0.5 px-3 py-1.5 ${tab === "closed" ? "active" : ""}`}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <span>Closed</span>
        </button>
        <button type="button" onClick={() => setTab("excel")} className={`flex flex-col items-center gap-0.5 px-3 py-1.5 ${tab === "excel" ? "active" : ""}`}>
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/></svg>
          <span>Excel</span>
        </button>
        <a href="/udhar" className="flex flex-col items-center gap-0.5 px-3 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2"/><path d="M2 9.1C2.6 10.6 4.2 11 5.5 11"/></svg>
          <span>Udhar</span>
        </a>
      </nav>
    </div>
  );
}
