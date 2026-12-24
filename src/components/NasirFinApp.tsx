"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Home,
  Wallet,
  CheckCircle2,
  FileSpreadsheet,
  Plus,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Clock,
  Download,
  Upload,
  Lock,
  Trash2,
  RotateCcw,
  FileDown,
  Eye,
  Calendar,
} from "lucide-react";
import type { Lang, LoanWithInstallments, Installment } from "@/lib/types";
import { getT } from "@/lib/i18n";
import { formatINR, formatShortDate, formatMonthLabel } from "@/lib/format";
import { downloadAllLoansPdf, downloadLoanPdf } from "@/lib/pdf";
import PinLockScreen from "./PinLockScreen";
import NewLoanModal from "./NewLoanModal";
import LoanDetailsModal from "./LoanDetailsModal";

type TabKey = "home" | "loans" | "closed" | "excel";

interface FlattenedInstallment extends Installment {
  loan_title: string;
  group_tag: string;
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
  const [expandedLoanId, setExpandedLoanId] = useState<string | null>(null);
  const [detailsLoanId, setDetailsLoanId] = useState<string | null>(null);
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inline paid date editor in expanded schedule rows
  const [editPaidId, setEditPaidId] = useState<string | null>(null);
  const [editPaidDate, setEditPaidDate] = useState("");

  // Populated inside useEffect to avoid Next.js prerender Date mismatches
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
      // ignore storage errors
    }

    void checkAuth();
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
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

  async function handleTogglePaid(emi: Installment, customPaidDate?: string) {
    setBusyId(emi.id);
    try {
      const targetPaid = customPaidDate ? true : !emi.is_paid;
      const chosenDate = targetPaid
        ? customPaidDate || (todayIso && emi.due_date < todayIso ? emi.due_date : todayIso || emi.due_date)
        : null;

      const res = await fetch(`/api/installments/${emi.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_paid: targetPaid,
          paid_date: chosenDate,
        }),
      });
      if (!res.ok) throw new Error("Update failed");
      setEditPaidId(null);
      await fetchLoans();
      showToast(targetPaid ? `Paid saved (${formatShortDate(chosenDate)}) ✓` : "EMI marked Pending");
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

  const monthInstallments = useMemo(() => {
    if (!selectedMonth) return [];
    return allInstallments.filter((e) => e.due_date.startsWith(selectedMonth));
  }, [allInstallments, selectedMonth]);

  const monthStats = useMemo(() => {
    const payable = monthInstallments.reduce((s, e) => s + e.amount, 0);
    const paid = monthInstallments.filter((e) => e.is_paid).reduce((s, e) => s + e.amount, 0);
    const pending = payable - paid;
    return { payable, paid, pending };
  }, [monthInstallments]);

  const overdueList = useMemo(() => {
    if (!todayIso) return [];
    return allInstallments.filter((e) => !e.is_paid && e.due_date < todayIso);
  }, [allInstallments, todayIso]);

  const dueSoonList = useMemo(() => {
    if (!todayIso) return [];
    const base = new Date(`${todayIso}T00:00:00Z`);
    const seven = new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    return allInstallments.filter((e) => !e.is_paid && e.due_date >= todayIso && e.due_date <= seven);
  }, [allInstallments, todayIso]);

  const activeLoans = useMemo(() => {
    return loans.filter(
      (l) => l.status === "Active" && (groupFilter === "All" || l.group_tag === groupFilter)
    );
  }, [loans, groupFilter]);

  const closedLoans = useMemo(() => {
    return loans.filter((l) => l.status === "Closed");
  }, [loans]);

  const closedTotalAmount = useMemo(() => {
    return closedLoans.reduce((s, l) => s + l.total_amount, 0);
  }, [closedLoans]);

  const detailsLoan = useMemo(() => {
    if (!detailsLoanId) return null;
    return loans.find((l) => l.id === detailsLoanId) ?? null;
  }, [loans, detailsLoanId]);

  if (authState === "checking") {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4">
        <div className="glass-card rounded-3xl px-8 py-6 text-sm font-semibold text-slate-700">
          Loading {t.appName}...
        </div>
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
    <div className="min-h-dvh pb-24 sm:pb-12">
      {/* Top Header */}
      <header className="sticky top-0 z-30 px-4 pt-3 pb-2">
        <div className="mx-auto max-w-4xl glass-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">{t.appName}</h1>
            <p className="text-[11px] font-medium text-slate-500">{t.tagline}</p>
          </div>

          <div className="hidden sm:flex items-center gap-1 rounded-full bg-slate-100/80 p-1">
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
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="glass-pill px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-700 hover:bg-white transition"
            >
              {lang === "en" ? "EN" : "HI"}
            </button>
            <button
              type="button"
              onClick={() => setNewLoanOpen(true)}
              className="flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 active:scale-95 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">{t.newLoan}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-3 space-y-4">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* HOME TAB */}
        {tab === "home" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800">
                {t.thisMonth} • {selectedMonth ? formatMonthLabel(selectedMonth) : ""}
              </h2>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="glass-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              <div className="glass-card rounded-2xl p-3.5 sm:p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t.payable}</p>
                <p className="mt-1 text-lg sm:text-2xl font-bold text-slate-900">{formatINR(monthStats.payable)}</p>
              </div>
              <div className="glass-card rounded-2xl p-3.5 sm:p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">{t.paid}</p>
                <p className="mt-1 text-lg sm:text-2xl font-bold text-emerald-700">{formatINR(monthStats.paid)}</p>
              </div>
              <div className="glass-card rounded-2xl p-3.5 sm:p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">{t.pending}</p>
                <p className="mt-1 text-lg sm:text-2xl font-bold text-amber-700">{formatINR(monthStats.pending)}</p>
              </div>
            </div>

            {(overdueList.length > 0 || dueSoonList.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {overdueList.length > 0 && (
                  <div className="glass-card rounded-2xl p-4 border-l-4 border-l-rose-500">
                    <div className="flex items-center gap-2 text-rose-700 font-bold text-xs uppercase tracking-wide mb-2.5">
                      <AlertTriangle className="h-4 w-4" />
                      {t.overdue} ({overdueList.length})
                    </div>
                    <div className="space-y-2">
                      {overdueList.slice(0, 4).map((emi) => (
                        <div key={emi.id} className="flex items-center justify-between gap-2 text-sm">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{emi.loan_title}</p>
                            <p className="text-xs text-slate-500">{formatShortDate(emi.due_date)}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-rose-700">{formatINR(emi.amount)}</span>
                            <button
                              type="button"
                              disabled={busyId === emi.id}
                              onClick={() => handleTogglePaid(emi)}
                              className="rounded-xl bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              {t.markPaid}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {dueSoonList.length > 0 && (
                  <div className="glass-card rounded-2xl p-4 border-l-4 border-l-amber-500">
                    <div className="flex items-center gap-2 text-amber-700 font-bold text-xs uppercase tracking-wide mb-2.5">
                      <Clock className="h-4 w-4" />
                      {t.dueSoon} ({dueSoonList.length})
                    </div>
                    <div className="space-y-2">
                      {dueSoonList.slice(0, 4).map((emi) => (
                        <div key={emi.id} className="flex items-center justify-between gap-2 text-sm">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{emi.loan_title}</p>
                            <p className="text-xs text-slate-500">{formatShortDate(emi.due_date)}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-slate-900">{formatINR(emi.amount)}</span>
                            <button
                              type="button"
                              disabled={busyId === emi.id}
                              onClick={() => handleTogglePaid(emi)}
                              className="rounded-xl bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                            >
                              {t.markPaid}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <section className="glass-card rounded-3xl p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">{t.dueListTitle}</h3>
              {loading ? (
                <p className="text-sm text-slate-500 py-4">Loading...</p>
              ) : monthInstallments.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">{t.noDueThisMonth}</p>
              ) : (
                <div className="divide-y divide-slate-200/70">
                  {monthInstallments.map((emi) => (
                    <div key={emi.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900 text-sm truncate">{emi.loan_title}</p>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {emi.group_tag}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          #{emi.sr_no} • {formatShortDate(emi.due_date)}
                          {emi.is_paid && emi.paid_date ? ` • ${t.paidOn} ${formatShortDate(emi.paid_date)}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-sm font-bold text-slate-900">{formatINR(emi.amount)}</span>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => handleTogglePaid(emi)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                            emi.is_paid
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-900 text-white hover:bg-slate-800"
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

        {/* ACTIVE LOANS TAB */}
        {tab === "loans" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-800">
                {t.activeLoans} ({activeLoans.length})
              </h2>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {groupTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setGroupFilter(tag)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                      groupFilter === tag
                        ? "bg-slate-900 text-white"
                        : "glass-pill text-slate-700 hover:bg-white"
                    }`}
                  >
                    {tag === "All" ? t.allGroups : tag}
                  </button>
                ))}
              </div>
            </div>

            {activeLoans.length === 0 ? (
              <div className="glass-card rounded-3xl p-8 text-center">
                <p className="text-sm text-slate-600 mb-4">{t.noActiveLoans}</p>
                <button
                  type="button"
                  onClick={() => setNewLoanOpen(true)}
                  className="rounded-2xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-blue-700"
                >
                  + {t.newLoan}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {activeLoans.map((loan) => {
                  const pct =
                    loan.logged_installments > 0
                      ? Math.round((loan.paid_count / loan.logged_installments) * 100)
                      : 0;
                  const expanded = expandedLoanId === loan.id;
                  return (
                    <div key={loan.id} className="glass-card rounded-3xl p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900">{loan.title}</h3>
                            <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[11px] font-semibold">
                              {loan.group_tag}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {t.nextDue}: {formatShortDate(loan.next_due_date)} • {loan.paid_count}/{loan.logged_installments} {t.paid}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-base font-bold text-slate-900">{formatINR(loan.pending_amount)}</p>
                          <p className="text-[11px] text-slate-500">{t.pending}</p>
                        </div>
                      </div>

                      <div className="mt-3 h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-600">
                          {t.paid}: {formatINR(loan.paid_amount)} / {formatINR(loan.total_amount)}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setDetailsLoanId(loan.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {t.details}
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadLoanPdf(loan)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLoanStatus(loan.id, "Closed")}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            {t.closeLoan}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLoan(loan.id)}
                            aria-label={t.deleteLoan}
                            className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedLoanId(expanded ? null : loan.id)}
                            className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-semibold text-white"
                          >
                            {t.schedule}
                            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-4 pt-3 border-t border-slate-200/70 divide-y divide-slate-200/60 max-h-96 overflow-y-auto">
                          {loan.installments.map((emi) => {
                            const isEditing = editPaidId === emi.id;
                            return (
                              <div key={emi.id} className="py-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-900">#{emi.sr_no}</span>
                                    <span className="text-slate-600">{formatShortDate(emi.due_date)}</span>
                                    {emi.is_paid && emi.paid_date && (
                                      <button
                                        type="button"
                                        title={t.editPaidDate}
                                        onClick={() => {
                                          setEditPaidId(isEditing ? null : emi.id);
                                          setEditPaidDate(emi.paid_date || emi.due_date);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                      >
                                        <Calendar className="h-3 w-3" />
                                        {formatShortDate(emi.paid_date)}
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-bold text-slate-900">{formatINR(emi.amount)}</span>
                                    <button
                                      type="button"
                                      disabled={busyId === emi.id}
                                      onClick={() => handleTogglePaid(emi)}
                                      className={`rounded-lg px-2.5 py-1 font-semibold ${
                                        emi.is_paid
                                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                          : "bg-slate-900 text-white"
                                      }`}
                                    >
                                      {emi.is_paid ? t.markPending : t.markPaid}
                                    </button>
                                  </div>
                                </div>

                                {isEditing && (
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5 bg-slate-50/90 rounded-xl p-2">
                                    <input
                                      type="date"
                                      value={editPaidDate}
                                      onChange={(e) => setEditPaidDate(e.target.value)}
                                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setEditPaidDate(emi.due_date)}
                                      className="rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700"
                                    >
                                      Due Date
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === emi.id}
                                      onClick={() => handleTogglePaid(emi, editPaidDate)}
                                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                    >
                                      {t.saveDate}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CLOSED TAB */}
        {tab === "closed" && (
          <div className="space-y-4">
            <div className="glass-card rounded-3xl p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.closedTotal}</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{formatINR(closedTotalAmount)}</p>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </div>

            {closedLoans.length === 0 ? (
              <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
                {t.noClosedLoans}
              </div>
            ) : (
              <div className="space-y-2.5">
                {closedLoans.map((loan) => (
                  <div key={loan.id} className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm truncate">{loan.title}</h3>
                        <span className="rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">
                          {t.statusClosed}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {loan.group_tag} • {loan.paid_count} EMIs • {formatShortDate(loan.closed_date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-bold text-slate-900 text-sm mr-1">{formatINR(loan.total_amount)}</span>
                      <button
                        type="button"
                        onClick={() => setDetailsLoanId(loan.id)}
                        title={t.details}
                        className="rounded-xl bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadLoanPdf(loan)}
                        title={t.downloadPdf}
                        className="rounded-xl bg-slate-100 p-2 text-slate-700 hover:bg-slate-200"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoanStatus(loan.id, "Active")}
                        title={t.reopenLoan}
                        className="rounded-xl bg-slate-100 p-2 text-slate-700 hover:bg-slate-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* EXCEL & REPORTS TAB */}
        {tab === "excel" && (
          <div className="space-y-4">
            <div className="glass-card rounded-3xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">{t.excelTitle}</h2>

              <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600 leading-relaxed">{t.allLoansPdfDesc}</p>
                <button
                  type="button"
                  disabled={loans.length === 0}
                  onClick={() => downloadAllLoansPdf(loans)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shrink-0 hover:bg-slate-800 disabled:opacity-50"
                >
                  <FileDown className="h-4 w-4" />
                  {t.allLoansPdf}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600 leading-relaxed">{t.excelExportDesc}</p>
                <a
                  href="/api/excel/export"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shrink-0 hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" />
                  {t.excelExportBtn}
                </a>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600 leading-relaxed">{t.excelImportDesc}</p>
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
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shrink-0 hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Upload className="h-4 w-4" />
                    {importing ? t.importing : t.excelImportBtn}
                  </button>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-3xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900">{t.settings}</h2>
              <div className="flex items-center justify-between py-2 border-b border-slate-200/60">
                <span className="text-sm font-medium text-slate-700">{t.language}</span>
                <button
                  type="button"
                  onClick={toggleLang}
                  className="glass-pill rounded-xl px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white"
                >
                  {lang === "en" ? "English → Hinglish" : "Hinglish → English"}
                </button>
              </div>
              <div className="flex items-center justify-between pt-1">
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

      {/* Mobile/Tablet Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 glass-nav px-2 pt-2 pb-3">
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
                className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-semibold transition ${
                  active ? "text-blue-600 bg-blue-50/80" : "text-slate-500"
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <NewLoanModal
        open={newLoanOpen}
        lang={lang}
        onClose={() => setNewLoanOpen(false)}
        onCreated={() => {
          void fetchLoans();
          showToast("Loan saved ✓");
        }}
      />

      <LoanDetailsModal
        loan={detailsLoan}
        lang={lang}
        onClose={() => setDetailsLoanId(null)}
        onRefresh={fetchLoans}
        onToast={showToast}
      />
    </div>
  );
}
