"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Printer,
  Download,
  Plus,
  Trash2,
  Cloud,
  Copy,
  Check,
  X,
} from "lucide-react";
import type {
  AttendanceLog,
  AttendanceProfile,
  AttendanceStatus,
  Lang,
  SalaryPayout,
  SalaryTransaction,
} from "@/lib/types";
import {
  daysInMonth,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getDayOfWeek,
  getLocalMonthIso,
  getLocalTodayIso,
} from "@/lib/format";
import {
  DEFAULT_ATTENDANCE_PROFILE,
  STATUS_META,
  calculateMonthSalary,
  computeTimeMetrics,
  timeToMinutes,
} from "@/lib/attendanceEngine";
import PinLockScreen from "@/components/PinLockScreen";
import BottomNav from "@/components/BottomNav";

type SubTab = "calendar" | "statement" | "ledger" | "setup";

const LOCAL_STORAGE_KEY = "nasirfin_attendance_v1";

const SQL_SETUP_SNIPPET = `create table if not exists public.attendance_settings (
  id text primary key default 'default',
  config jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.attendance_logs (
  work_date date primary key,
  status text not null check (status in ('P','L','HD','A','LV','WO','H')),
  check_in text,
  check_out text,
  worked_hours numeric not null default 0,
  ot_hours numeric not null default 0,
  extra_pay numeric not null default 0,
  note text,
  updated_at timestamptz not null default now()
);
create table if not exists public.salary_transactions (
  id uuid primary key default gen_random_uuid(),
  month text not null,
  tx_date date not null,
  type text not null check (type in ('advance','bonus','deduction')),
  title text not null,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now()
);
create table if not exists public.salary_payouts (
  month text primary key,
  amount numeric not null default 0,
  paid_date date not null,
  mode text not null default 'Bank Transfer',
  updated_at timestamptz not null default now()
);`;

export default function AttendancePage() {
  const [authState, setAuthState] = useState<"checking" | "locked" | "open">("checking");
  const [lang, setLang] = useState<Lang>("hi");
  const [subTab, setSubTab] = useState<SubTab>("calendar");
  const [supabaseReady, setSupabaseReady] = useState<boolean | null>(null);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const [todayIso, setTodayIso] = useState("");
  const [month, setMonth] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [liveClock, setLiveClock] = useState("");
  const [toast, setToast] = useState("");

  const [profile, setProfile] = useState<AttendanceProfile>(DEFAULT_ATTENDANCE_PROFILE);
  const [logs, setLogs] = useState<Record<string, AttendanceLog>>({});
  const [transactions, setTransactions] = useState<SalaryTransaction[]>([]);
  const [receivedSalary, setReceivedSalary] = useState<Record<string, SalaryPayout>>({});

  // Day editor local controlled inputs
  const [edCheckIn, setEdCheckIn] = useState("");
  const [edCheckOut, setEdCheckOut] = useState("");
  const [edOt, setEdOt] = useState("0");
  const [edExtra, setEdExtra] = useState("0");
  const [edNote, setEdNote] = useState("");

  // Transaction modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<"advance" | "bonus" | "deduction">("advance");
  const [txAmount, setTxAmount] = useState("");
  const [txTitle, setTxTitle] = useState("");
  const [txDate, setTxDate] = useState("");

  // Actual received form
  const [recAmount, setRecAmount] = useState("");
  const [recDate, setRecDate] = useState("");
  const [recMode, setRecMode] = useState("Bank Transfer");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  useEffect(() => {
    const today = getLocalTodayIso();
    setTodayIso(today);
    setMonth(getLocalMonthIso());
    setSelectedDate(today);
    setTxDate(today);
    setRecDate(today);

    try {
      const savedLang = localStorage.getItem("nasirfin_lang");
      if (savedLang === "en" || savedLang === "hi") setLang(savedLang);
    } catch {
      // ignore
    }

    const tick = () => {
      const d = new Date();
      setLiveClock(
        `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`
      );
    };
    tick();
    const timer = setInterval(tick, 1000);

    void checkAuth();
    return () => clearInterval(timer);
  }, []);

  async function checkAuth() {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      if (data.authenticated) {
        setAuthState("open");
        await loadAttendance();
      } else {
        setAuthState("locked");
      }
    } catch {
      setAuthState("locked");
    }
  }

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.profile) setProfile({ ...DEFAULT_ATTENDANCE_PROFILE, ...parsed.profile });
      if (parsed.logs) setLogs(parsed.logs);
      if (Array.isArray(parsed.transactions)) setTransactions(parsed.transactions);
      if (parsed.receivedSalary) setReceivedSalary(parsed.receivedSalary);
    } catch {
      // ignore
    }
  }

  function saveLocalCache(
    nextProfile: AttendanceProfile,
    nextLogs: Record<string, AttendanceLog>,
    nextTxs: SalaryTransaction[],
    nextPayouts: Record<string, SalaryPayout>
  ) {
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({
          profile: nextProfile,
          logs: nextLogs,
          transactions: nextTxs,
          receivedSalary: nextPayouts,
        })
      );
    } catch {
      // ignore
    }
  }

  async function loadAttendance() {
    try {
      const res = await fetch("/api/attendance", { cache: "no-store" });
      if (res.status === 401) {
        setAuthState("locked");
        return;
      }
      const data = await res.json();
      if (data.supabaseReady) {
        setSupabaseReady(true);
        const prof = data.profile ? { ...DEFAULT_ATTENDANCE_PROFILE, ...data.profile } : DEFAULT_ATTENDANCE_PROFILE;
        const lgs = data.logs || {};
        const txs = Array.isArray(data.transactions) ? data.transactions : [];
        const pays = data.receivedSalary || {};
        setProfile(prof);
        setLogs(lgs);
        setTransactions(txs);
        setReceivedSalary(pays);
        saveLocalCache(prof, lgs, txs, pays);
      } else {
        setSupabaseReady(false);
        loadLocalCache();
      }
    } catch {
      setSupabaseReady(false);
      loadLocalCache();
    }
  }

  async function syncServer(payload: Record<string, unknown>) {
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (data.supabaseReady === true) setSupabaseReady(true);
      return data;
    } catch {
      return null;
    }
  }

  // Sync day editor fields when selectedDate or logs change
  useEffect(() => {
    if (!selectedDate) return;
    const rec = logs[selectedDate];
    if (rec) {
      setEdCheckIn(rec.checkIn || "");
      setEdCheckOut(rec.checkOut || "");
      setEdOt(String(rec.otHours ?? 0));
      setEdExtra(String(rec.extraPay ?? 0));
      setEdNote(rec.note || "");
    } else {
      setEdCheckIn(profile.shiftStart);
      setEdCheckOut(profile.shiftEnd);
      setEdOt("0");
      setEdExtra("0");
      setEdNote("");
    }
  }, [selectedDate, logs, profile.shiftStart, profile.shiftEnd]);

  const sal = useMemo(() => {
    if (!month) return null;
    return calculateMonthSalary(month, profile, logs, transactions, receivedSalary);
  }, [month, profile, logs, transactions, receivedSalary]);

  useEffect(() => {
    if (!month || !sal) return;
    const existing = receivedSalary[month];
    if (existing) {
      setRecAmount(String(existing.amount));
      setRecDate(existing.date);
      setRecMode(existing.mode);
    } else {
      setRecAmount(String(Math.round(sal.projectedNet)));
      setRecDate(todayIso || getLocalTodayIso());
    }
  }, [month, receivedSalary, sal?.projectedNet, todayIso]);

  if (authState === "checking") {
    return (
      <div className="min-h-dvh p-4 sm:p-8 max-w-4xl mx-auto space-y-4">
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-44 rounded-[26px]" />
        <div className="skeleton h-60 rounded-2xl" />
      </div>
    );
  }

  if (authState === "locked") {
    return (
      <PinLockScreen
        lang={lang}
        onToggleLang={() => {
          const next = lang === "en" ? "hi" : "en";
          setLang(next);
          try { localStorage.setItem("nasirfin_lang", next); } catch { /* ignore */ }
        }}
        onUnlocked={() => {
          setAuthState("open");
          void loadAttendance();
        }}
      />
    );
  }

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    const nextM = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    setMonth(nextM);
    setSelectedDate(`${nextM}-01`);
  }

  async function upsertLog(log: AttendanceLog, toastMsg?: string) {
    const nextLogs = { ...logs, [log.date]: log };
    setLogs(nextLogs);
    saveLocalCache(profile, nextLogs, transactions, receivedSalary);
    if (toastMsg) notify(toastMsg);
    await syncServer({ action: "upsert_log", log });
  }

  async function quickMark(dateStr: string, status: AttendanceStatus) {
    const existing = logs[dateStr];
    const noTime = ["A", "LV", "WO", "H"].includes(status);
    const checkIn = noTime ? "" : existing?.checkIn || (status === "L" ? "10:05" : profile.shiftStart);
    const checkOut = noTime ? "" : existing?.checkOut || (status === "HD" ? "14:00" : profile.shiftEnd);
    const m = noTime ? { workedHours: 0, otHours: 0 } : computeTimeMetrics(checkIn, checkOut, profile);
    const rec: AttendanceLog = {
      date: dateStr,
      status,
      checkIn,
      checkOut,
      workedHours: status === "HD" ? Math.min(m.workedHours || 4.5, profile.shiftHours / 2) : m.workedHours,
      otHours: noTime ? 0 : existing?.otHours ?? m.otHours,
      extraPay: existing?.extraPay ?? 0,
      note: existing?.note ?? "",
    };
    setSelectedDate(dateStr);
    await upsertLog(rec, `Marked ${STATUS_META[status].label} (${dateStr})`);
  }

  async function handlePunchIn() {
    const d = new Date();
    const now = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const today = getLocalTodayIso();
    const shiftStartM = timeToMinutes(profile.shiftStart) ?? 570;
    const nowM = timeToMinutes(now) ?? shiftStartM;
    const isLate = nowM - shiftStartM > Number(profile.graceMinutes || 15);
    const cur = logs[today];
    const rec: AttendanceLog = {
      date: today,
      status: isLate ? "L" : "P",
      checkIn: now,
      checkOut: cur?.checkOut || "",
      workedHours: cur?.checkOut ? computeTimeMetrics(now, cur.checkOut, profile).workedHours : 0,
      otHours: cur?.otHours || 0,
      extraPay: cur?.extraPay || 0,
      note: cur?.note || (isLate ? "Punched in late" : "Punched in on time"),
    };
    setMonth(today.slice(0, 7));
    setSelectedDate(today);
    await upsertLog(rec, `Punched In at ${now} (${isLate ? "Late" : "Present"})`);
  }

  async function handlePunchOut() {
    const d = new Date();
    const now = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const today = getLocalTodayIso();
    const cur = logs[today];
    const inTime = cur?.checkIn || profile.shiftStart;
    const m = computeTimeMetrics(inTime, now, profile);
    const rec: AttendanceLog = {
      date: today,
      status: cur?.status || "P",
      checkIn: inTime,
      checkOut: now,
      workedHours: m.workedHours,
      otHours: m.otHours,
      extraPay: cur?.extraPay || 0,
      note: cur?.note || "",
    };
    setMonth(today.slice(0, 7));
    setSelectedDate(today);
    await upsertLog(rec, `Punched Out at ${now} (${m.workedHours}h${m.otHours > 0 ? `, +${m.otHours}h OT` : ""})`);
  }

  async function handleClearDay() {
    if (!selectedDate) return;
    const next = { ...logs };
    delete next[selectedDate];
    setLogs(next);
    saveLocalCache(profile, next, transactions, receivedSalary);
    notify(`Cleared ${selectedDate}`);
    await syncServer({ action: "delete_log", date: selectedDate });
  }

  async function handleSaveDayEditor(e: React.FormEvent) {
    e.preventDefault();
    const curStatus = logs[selectedDate]?.status || "P";
    const noTime = ["A", "LV", "WO", "H"].includes(curStatus);
    const metrics = computeTimeMetrics(edCheckIn, edCheckOut, profile);
    const rec: AttendanceLog = {
      date: selectedDate,
      status: curStatus,
      checkIn: edCheckIn,
      checkOut: edCheckOut,
      workedHours: noTime
        ? 0
        : metrics.workedHours || (curStatus === "HD" ? profile.shiftHours / 2 : profile.shiftHours),
      otHours: Math.max(0, Number(edOt || 0)),
      extraPay: Math.max(0, Number(edExtra || 0)),
      note: edNote.trim(),
    };
    await upsertLog(rec, `Saved ${selectedDate}`);
  }

  async function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(txAmount || 0);
    if (!txTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const dStr = txDate || getLocalTodayIso();
    const newTx: SalaryTransaction = {
      id: `tx_${Date.now()}`,
      month: dStr.slice(0, 7),
      date: dStr,
      type: txType,
      title: txTitle.trim(),
      amount: amt,
    };
    const resp = await syncServer({ action: "add_tx", tx: newTx });
    if (resp?.id) newTx.id = String(resp.id);
    const nextTxs = [newTx, ...transactions];
    setTransactions(nextTxs);
    saveLocalCache(profile, logs, nextTxs, receivedSalary);
    setTxModalOpen(false);
    setTxAmount("");
    setTxTitle("");
    notify("Entry saved & salary updated");
  }

  async function handleDeleteTransaction(id: string) {
    const nextTxs = transactions.filter((t) => t.id !== id);
    setTransactions(nextTxs);
    saveLocalCache(profile, logs, nextTxs, receivedSalary);
    notify("Entry removed");
    await syncServer({ action: "delete_tx", id });
  }

  async function handleSavePayout(e: React.FormEvent) {
    e.preventDefault();
    const payout: SalaryPayout = {
      month,
      amount: Number(recAmount || 0),
      date: recDate || getLocalTodayIso(),
      mode: recMode,
    };
    const next = { ...receivedSalary, [month]: payout };
    setReceivedSalary(next);
    saveLocalCache(profile, logs, transactions, next);
    notify("Salary payout record saved");
    await syncServer({ action: "save_payout", payout });
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    saveLocalCache(profile, logs, transactions, receivedSalary);
    notify("Salary setup saved & recalculated");
    await syncServer({ action: "save_profile", profile });
  }

  function exportCsv() {
    const total = daysInMonth(month);
    const rows = [["Date", "Status", "CheckIn", "CheckOut", "WorkedHours", "OvertimeHours", "ExtraPay", "Note"]];
    for (let d = 1; d <= total; d++) {
      const ds = `${month}-${String(d).padStart(2, "0")}`;
      const r = logs[ds];
      if (r) {
        rows.push([
          ds,
          r.status,
          r.checkIn || "",
          r.checkOut || "",
          String(r.workedHours || 0),
          String(r.otHours || 0),
          String(r.extraPay || 0),
          r.note || "",
        ]);
      }
    }
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nasirfin-attendance-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadJsonBackup() {
    const blob = new Blob([JSON.stringify({ profile, logs, transactions, receivedSalary }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nasirfin-salary-backup-${getLocalTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Backup downloaded");
  }

  const todayRec = todayIso ? logs[todayIso] : undefined;
  const totalDays = month ? daysInMonth(month) : 30;
  const firstDow = month ? getDayOfWeek(`${month}-01`) : 0;
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const monthTxs = transactions.filter((t) => t.month === month);

  return (
    <div className="min-h-dvh pb-28 text-[#2B1A10]">
      {/* Header */}
      <header className="sticky top-0 z-30 fin-header px-4 py-3">
        <div className="mx-auto max-w-4xl flex flex-wrap items-center justify-between gap-2.5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FBF8F1] to-[#EADBC0] border border-[#CEBFA9] text-xs font-extrabold text-[#5A2F1F] shadow-sm">
              NF
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <span className="font-serif-lux text-base font-semibold text-[#2B1A10]">Personal Salary</span>
                {supabaseReady === true && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E7F3EB] text-[#166534] border border-[#C6E1CF] font-semibold">
                    Cloud Synced
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#6E5D4F]">
                {profile.userName} · {profile.workplace}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#FFFAF2] border border-[#E2D8CB] px-3 py-1 text-xs font-semibold tabular text-[#6E5D4F]">
              <span className="h-2 w-2 rounded-full bg-[#166534]" />
              {liveClock}
            </span>

            <div className="flex items-center gap-1 rounded-full bg-[#FFFAF2] border border-[#E2D8CB] px-2 py-1">
              <button type="button" onClick={() => shiftMonth(-1)} className="p-1 text-[#6E5D4F] hover:text-[#2B1A10]">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  if (e.target.value) {
                    setMonth(e.target.value);
                    setSelectedDate(`${e.target.value}-01`);
                  }
                }}
                className="bg-transparent text-xs font-semibold tabular focus:outline-none text-[#2B1A10]"
              />
              <button type="button" onClick={() => shiftMonth(1)} className="p-1 text-[#6E5D4F] hover:text-[#2B1A10]">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4 space-y-5">
        {/* Cloud SQL Prompt if tables not created yet */}
        {supabaseReady === false && (
          <div className="fin-hero p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-[#9A7020] shrink-0" />
              <span>
                Local storage active. Supabase cloud sync permanent karne ke liye SQL schema run karein.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSqlModal(true)}
              className="rounded-full fin-btn-primary px-3.5 py-1.5 text-xs font-semibold shrink-0 self-start sm:self-auto"
            >
              Setup Cloud SQL
            </button>
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="flex items-center gap-1 rounded-full bg-[#EAE1D5] p-1 overflow-x-auto whitespace-nowrap">
          {(
            [
              ["calendar", "Today & Calendar"],
              ["statement", "Auto Salary Slip"],
              ["ledger", "Advance & Payout"],
              ["setup", "My Salary Setup"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                subTab === k ? "bg-[#FFFAF2] text-[#2B1A10] shadow-sm" : "text-[#6E5D4F] hover:text-[#2B1A10]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── 1. TODAY & CALENDAR ── */}
        {subTab === "calendar" && sal && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Punch Console */}
              <div className="lg:col-span-7 fin-card p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A7020]">
                      Today · {formatShortDate(todayIso)}
                    </div>
                    <h2 className="font-serif-lux text-2xl font-semibold mt-0.5 text-[#2B1A10]">
                      {todayRec ? STATUS_META[todayRec.status].label : "Ready to Punch In"}
                    </h2>
                    <p className="text-xs text-[#6E5D4F] mt-1 tabular">
                      {todayRec?.checkIn ? `In: ${todayRec.checkIn}` : "Not punched in"}
                      {todayRec?.checkOut
                        ? ` · Out: ${todayRec.checkOut} (${todayRec.workedHours}h${todayRec.otHours > 0 ? `, +${todayRec.otHours}h OT` : ""})`
                        : ""}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={handlePunchIn} className="rounded-full fin-btn-primary px-4 py-2 text-xs font-semibold">
                      Punch In
                    </button>
                    <button type="button" onClick={handlePunchOut} className="rounded-full fin-btn-outline px-4 py-2 text-xs font-semibold">
                      Punch Out
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EDE5D9] flex flex-wrap gap-1.5">
                  {(["P", "L", "HD", "A", "LV", "WO", "H"] as AttendanceStatus[]).map((st) => {
                    const active = todayRec?.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void quickMark(todayIso, st)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                          active ? `${STATUS_META[st].badgeClass} ring-1 ring-current` : "fin-pill"
                        }`}
                      >
                        {st} · {STATUS_META[st].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Champagne Salary Card */}
              <div className="lg:col-span-5 fin-hero p-5 sm:p-6 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A7020]">
                      {formatMonthLabel(month)}
                    </div>
                    <div className="text-xs text-[#6E5D4F]">Earned Till Date ({sal.effectiveEarnedDays}d)</div>
                  </div>
                  <span className="rounded-full bg-[#FFFAF2]/80 border border-[#CEBFA9] px-2.5 py-0.5 text-[11px] font-semibold capitalize">
                    {profile.payType}
                  </span>
                </div>

                <div className="font-serif-lux text-3xl sm:text-4xl font-semibold tabular text-[#2B1A10]">
                  {formatINR(sal.earnedNet)}
                </div>

                {profile.payType === "monthly" && (
                  <div className="pt-2 border-t border-[#CEBFA9]/70 flex items-center justify-between text-xs">
                    <span className="text-[#6E5D4F]">Projected Month-End</span>
                    <span className="font-bold tabular text-sm">{formatINR(sal.projectedNet)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-[#6E5D4F]">
                  <span className="tabular">
                    OT <strong className="text-[#166534]">+{formatINR(sal.otPay)}</strong> · Adv{" "}
                    <strong className="text-[#9F2B2B]">-{formatINR(sal.advanceTotal)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab("statement")}
                    className="font-semibold text-[#9A7020] hover:underline"
                  >
                    Slip →
                  </button>
                </div>
              </div>
            </div>

            {/* Calendar + Day Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 fin-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif-lux text-lg font-semibold">{formatMonthLabel(month)}</h3>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full border bg-[#E7F3EB] text-[#166534] border-[#C6E1CF] font-semibold">{sal.presentDays} P</span>
                    <span className="px-2.5 py-0.5 rounded-full border bg-[#FEF3C7] text-[#B45309] border-[#FDE68A] font-semibold">{sal.lateDays} L</span>
                    <span className="px-2.5 py-0.5 rounded-full border bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] font-semibold">{sal.halfDays} HD</span>
                    <span className="px-2.5 py-0.5 rounded-full border bg-[#F7E9E6] text-[#9F2B2B] border-[#E6C9C3] font-semibold">{sal.absentDays} A</span>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase text-[#6E5D4F]">
                  {dayNames.map((dn, idx) => (
                    <div key={dn} className={idx === 0 ? "text-[#9F2B2B]" : ""}>
                      {dn}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: firstDow }).map((_, idx) => (
                    <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-xl bg-[#F0E9DF]/50" />
                  ))}
                  {Array.from({ length: totalDays }).map((_, idx) => {
                    const d = idx + 1;
                    const ds = `${month}-${String(d).padStart(2, "0")}`;
                    const rec = logs[ds];
                    const isSel = ds === selectedDate;
                    const isToday = ds === todayIso;
                    return (
                      <button
                        key={ds}
                        type="button"
                        onClick={() => setSelectedDate(ds)}
                        className={`h-14 sm:h-16 rounded-xl p-1.5 flex flex-col justify-between text-left border transition ${
                          isSel
                            ? "bg-[#FFFAF2] border-[#9A7020] ring-2 ring-[#9A7020]/20"
                            : "bg-[#FAF6EE] border-[#E2D8CB] hover:bg-[#FFFAF2]"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className={`text-xs font-semibold tabular ${
                              isToday ? "px-1.5 py-0.5 rounded-full bg-[#3D271A] text-[#FFFAF2]" : ""
                            }`}
                          >
                            {d}
                          </span>
                          {rec && rec.otHours > 0 && (
                            <span className="hidden sm:inline text-[10px] font-semibold text-[#166534]">
                              +{rec.otHours}h
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between w-full">
                          {rec ? (
                            <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold border leading-none ${STATUS_META[rec.status].badgeClass}`}>
                              {rec.status}
                            </span>
                          ) : (
                            <span className="text-xs text-[#B8AB9C]">·</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Day Editor */}
              <form onSubmit={handleSaveDayEditor} className="lg:col-span-4 fin-card p-5 space-y-3.5 h-fit">
                <div className="flex items-start justify-between border-b border-[#EDE5D9] pb-2.5">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider font-semibold text-[#9A7020]">
                      Day Inspector
                    </div>
                    <div className="font-serif-lux text-base font-semibold tabular">
                      {formatShortDate(selectedDate)}
                    </div>
                  </div>
                  {logs[selectedDate] && (
                    <button
                      type="button"
                      onClick={() => void handleClearDay()}
                      className="rounded-full bg-[#F7E9E6] text-[#9F2B2B] px-2.5 py-1 text-xs font-semibold"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(["P", "L", "HD", "A", "LV", "WO", "H"] as AttendanceStatus[]).map((st) => {
                    const active = logs[selectedDate]?.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void quickMark(selectedDate, st)}
                        className={`py-1.5 rounded-xl text-xs font-semibold border transition ${
                          active ? `${STATUS_META[st].badgeClass} ring-1 ring-current` : "fin-pill"
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1 block">
                    <span className="text-[#6E5D4F] font-medium">Check In</span>
                    <input
                      type="time"
                      value={edCheckIn}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEdCheckIn(v);
                        if (v && edCheckOut) {
                          setEdOt(String(computeTimeMetrics(v, edCheckOut, profile).otHours));
                        }
                      }}
                      className="w-full fin-input rounded-xl px-2.5 py-1.5 tabular"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[#6E5D4F] font-medium">Check Out</span>
                    <input
                      type="time"
                      value={edCheckOut}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEdCheckOut(v);
                        if (edCheckIn && v) {
                          setEdOt(String(computeTimeMetrics(edCheckIn, v, profile).otHours));
                        }
                      }}
                      className="w-full fin-input rounded-xl px-2.5 py-1.5 tabular"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[#6E5D4F] font-medium">Overtime (h)</span>
                    <input
                      type="number"
                      min="0"
                      max="16"
                      step="0.5"
                      value={edOt}
                      onChange={(e) => setEdOt(e.target.value)}
                      className="w-full fin-input rounded-xl px-2.5 py-1.5 tabular"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[#6E5D4F] font-medium">Extra Pay (₹)</span>
                    <input
                      type="number"
                      min="0"
                      value={edExtra}
                      onChange={(e) => setEdExtra(e.target.value)}
                      className="w-full fin-input rounded-xl px-2.5 py-1.5 tabular"
                    />
                  </label>
                </div>

                <label className="space-y-1 block text-xs">
                  <span className="text-[#6E5D4F] font-medium">Work Note</span>
                  <input
                    type="text"
                    value={edNote}
                    onChange={(e) => setEdNote(e.target.value)}
                    placeholder="Site visit, OT reason..."
                    className="w-full fin-input rounded-xl px-3 py-2"
                  />
                </label>

                <button type="submit" className="w-full rounded-full fin-btn-primary py-2.5 text-xs font-semibold">
                  Save Day &amp; Update Salary
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ── 2. AUTO SALARY STATEMENT ── */}
        {subTab === "statement" && sal && (
          <div className="space-y-4">
            <div className="fin-card p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#6E5D4F]">
                Day Value: <strong className="text-[#2B1A10] tabular">{formatINR(sal.dailyRate)}</strong> · OT Rate:{" "}
                <strong className="text-[#2B1A10] tabular">
                  {formatINR(sal.hourlyRate * (profile.otEnabled ? profile.otMultiplier : 0))}/hr
                </strong>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-full fin-btn-outline px-3.5 py-1.5 text-xs font-semibold">
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full fin-btn-primary px-3.5 py-1.5 text-xs font-semibold">
                  <Printer className="h-3.5 w-3.5" /> Print / PDF
                </button>
              </div>
            </div>

            <div id="salary-print-area" className="fin-card p-5 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#CEBFA9]">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#9A7020]">
                    Monthly Salary Statement
                  </div>
                  <div className="font-serif-lux text-2xl font-semibold mt-0.5">{profile.userName}</div>
                  <div className="text-xs text-[#6E5D4F]">
                    {profile.workplace} · {formatMonthLabel(month)}
                  </div>
                </div>
                <div className="text-xs sm:text-right text-[#6E5D4F]">
                  <div className="font-semibold text-[#2B1A10] capitalize">Plan: {profile.payType}</div>
                  <div>Basis: {sal.basisDays} days · Shift {profile.shiftStart}–{profile.shiftEnd}</div>
                </div>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] p-3 text-xs">
                <div><div className="text-[#6E5D4F]">P</div><div className="font-bold text-[#166534] tabular">{sal.presentDays}</div></div>
                <div><div className="text-[#6E5D4F]">L</div><div className="font-bold text-[#B45309] tabular">{sal.lateDays}</div></div>
                <div><div className="text-[#6E5D4F]">HD</div><div className="font-bold text-[#0369A1] tabular">{sal.halfDays}</div></div>
                <div><div className="text-[#6E5D4F]">A</div><div className="font-bold text-[#9F2B2B] tabular">{sal.absentDays}</div></div>
                <div><div className="text-[#6E5D4F]">LV</div><div className="font-bold tabular">{sal.paidLeaveDays}</div></div>
                <div><div className="text-[#6E5D4F]">WO</div><div className="font-bold tabular">{sal.weekOffDays}</div></div>
                <div><div className="text-[#6E5D4F]">Paid d</div><div className="font-bold tabular">{sal.effectiveEarnedDays}</div></div>
                <div><div className="text-[#6E5D4F]">OT</div><div className="font-bold text-[#166534] tabular">{sal.otHours}h</div></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                <div className="rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] p-4 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#9A7020]">Earnings</div>
                  {profile.payType === "monthly" ? (
                    <>
                      <div className="flex justify-between"><span>Monthly Package</span><span className="tabular font-semibold">{formatINR(Number(profile.baseSalary) + Number(profile.allowance || 0))}</span></div>
                      <div className="flex justify-between text-[#9F2B2B]"><span>Absent / Half-Day Cut</span><span className="tabular">-{formatINR(sal.absenceCut)}</span></div>
                      <div className="flex justify-between text-[#9F2B2B]"><span>Late Rule Cut ({sal.latePenaltyDays}d)</span><span className="tabular">-{formatINR(sal.lateCut)}</span></div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between"><span>Earned Base</span><span className="tabular font-semibold">{formatINR(sal.earnedBaseTillDate)}</span></div>
                      <div className="flex justify-between"><span>Allowance</span><span className="tabular font-semibold">{formatINR(sal.earnedAllowTillDate)}</span></div>
                    </>
                  )}
                  <div className="flex justify-between text-[#166534]"><span>Overtime Pay ({sal.otHours}h)</span><span className="tabular font-semibold">+{formatINR(sal.otPay)}</span></div>
                  <div className="flex justify-between text-[#166534]"><span>Daily Extra / Travel</span><span className="tabular font-semibold">+{formatINR(sal.dailyExtraPay)}</span></div>
                  <div className="flex justify-between text-[#166534]"><span>Bonuses</span><span className="tabular font-semibold">+{formatINR(sal.bonusTotal)}</span></div>
                  <div className="flex justify-between pt-2 border-t border-[#E2D8CB] font-bold">
                    <span>Gross Payable</span><span className="tabular">{formatINR(sal.projectedGross)}</span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] p-4 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6E5D4F]">Deductions</div>
                  <div className="flex justify-between"><span>PF</span><span className="tabular">{formatINR(sal.projDed.pf)}</span></div>
                  <div className="flex justify-between"><span>ESI</span><span className="tabular">{formatINR(sal.projDed.esi)}</span></div>
                  <div className="flex justify-between"><span>TDS</span><span className="tabular">{formatINR(sal.projDed.tds)}</span></div>
                  <div className="flex justify-between"><span>Late Cash Fine</span><span className="tabular">{formatINR(sal.lateFixedFine)}</span></div>
                  <div className="flex justify-between text-[#B45309]"><span>Advance Taken</span><span className="tabular font-semibold">{formatINR(sal.advanceTotal)}</span></div>
                  <div className="flex justify-between"><span>Other Deductions</span><span className="tabular">{formatINR(sal.otherDedTotal)}</span></div>
                  <div className="flex justify-between pt-2 border-t border-[#E2D8CB] font-bold text-[#9F2B2B]">
                    <span>Total Deductions</span><span className="tabular">-{formatINR(sal.projDed.total)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl p-4 bg-[#E7F3EB] border border-[#C6E1CF] text-[#166534] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">Earned Till Date</div>
                    <div className="text-[11px] opacity-80">{sal.effectiveEarnedDays} paid days</div>
                  </div>
                  <div className="font-serif-lux text-2xl font-semibold tabular">{formatINR(sal.earnedNet)}</div>
                </div>
                <div className="fin-hero p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[#9A7020]">
                      {profile.payType === "monthly" ? "Projected Month-End Net" : "Net Payable"}
                    </div>
                    <div className="text-[11px] text-[#6E5D4F]">
                      {sal.received ? `Received ${formatINR(sal.received.amount)}` : "Not settled yet"}
                    </div>
                  </div>
                  <div className="font-serif-lux text-2xl font-semibold tabular">{formatINR(sal.projectedNet)}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── 3. ADVANCES, BONUSES & PAYOUT VERIFICATION ── */}
        {subTab === "ledger" && sal && (
          <div className="space-y-4">
            <form onSubmit={handleSavePayout} className="fin-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif-lux text-lg font-semibold">Actual Salary Received ({formatMonthLabel(month)})</h3>
                  <p className="text-xs text-[#6E5D4F]">Calculated: {formatINR(sal.projectedNet)}</p>
                </div>
                {sal.received && (
                  <span className="rounded-full px-3 py-1 text-xs font-semibold bg-[#E7F3EB] text-[#166534] border border-[#C6E1CF]">
                    Recorded {formatINR(sal.received.amount)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end">
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Amount Received (₹)</span>
                  <input required type="number" min="0" value={recAmount} onChange={(e) => setRecAmount(e.target.value)} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Date</span>
                  <input required type="date" value={recDate} onChange={(e) => setRecDate(e.target.value)} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Mode</span>
                  <select value={recMode} onChange={(e) => setRecMode(e.target.value)} className="w-full fin-input rounded-xl px-3 py-2">
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                  </select>
                </label>
                <button type="submit" className="rounded-full fin-btn-primary py-2.5 px-4 font-semibold">
                  Save Payout
                </button>
              </div>
            </form>

            <div className="fin-card overflow-hidden">
              <div className="p-4 sm:p-5 flex items-center justify-between border-b border-[#EDE5D9]">
                <div>
                  <h3 className="font-serif-lux text-lg font-semibold">Advances &amp; Bonuses</h3>
                  <p className="text-xs text-[#6E5D4F]">Automatically adjusts net salary</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTxModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full fin-btn-primary px-3.5 py-2 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Entry
                </button>
              </div>
              {monthTxs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6E5D4F]">No advances or bonuses in {formatMonthLabel(month)}.</div>
              ) : (
                <div className="divide-y divide-[#EDE5D9]">
                  {monthTxs.map((tx) => (
                    <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm">
                      <div>
                        <div className="font-semibold text-[#2B1A10]">{tx.title}</div>
                        <div className="text-[11px] text-[#6E5D4F] capitalize">
                          {tx.type} · {formatShortDate(tx.date)}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`tabular font-bold ${tx.type === "bonus" ? "text-[#166534]" : "text-[#9F2B2B]"}`}>
                          {tx.type === "bonus" ? "+" : "-"}{formatINR(tx.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTransaction(tx.id)}
                          className="p-1.5 rounded-full text-[#8C7A6B] hover:text-[#9F2B2B] hover:bg-[#F7E9E6]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── 4. MY SALARY SETUP ── */}
        {subTab === "setup" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleSaveProfile} className="fin-card p-5 space-y-4">
              <h2 className="font-serif-lux text-lg font-semibold">My Salary &amp; Shift Rules</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Your Name</span>
                  <input required value={profile.userName} onChange={(e) => setProfile({ ...profile, userName: e.target.value })} className="w-full fin-input rounded-xl px-3 py-2" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Workplace</span>
                  <input value={profile.workplace} onChange={(e) => setProfile({ ...profile, workplace: e.target.value })} className="w-full fin-input rounded-xl px-3 py-2" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Salary Type</span>
                  <select value={profile.payType} onChange={(e) => setProfile({ ...profile, payType: e.target.value as AttendanceProfile["payType"] })} className="w-full fin-input rounded-xl px-3 py-2">
                    <option value="monthly">Monthly Fixed</option>
                    <option value="daily">Daily Wage</option>
                    <option value="hourly">Hourly Rate</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Monthly Basis</span>
                  <select value={profile.monthlyBasis} onChange={(e) => setProfile({ ...profile, monthlyBasis: e.target.value as AttendanceProfile["monthlyBasis"] })} className="w-full fin-input rounded-xl px-3 py-2">
                    <option value="calendar">Calendar Days (28–31)</option>
                    <option value="fixed30">Fixed 30 Days</option>
                    <option value="fixed26">Fixed 26 Days</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Base Salary / Rate (₹)</span>
                  <input type="number" min="0" value={profile.baseSalary} onChange={(e) => setProfile({ ...profile, baseSalary: Number(e.target.value || 0) })} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Allowances (₹)</span>
                  <input type="number" min="0" value={profile.allowance} onChange={(e) => setProfile({ ...profile, allowance: Number(e.target.value || 0) })} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Shift Start</span>
                  <input type="time" value={profile.shiftStart} onChange={(e) => setProfile({ ...profile, shiftStart: e.target.value })} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Shift End</span>
                  <input type="time" value={profile.shiftEnd} onChange={(e) => setProfile({ ...profile, shiftEnd: e.target.value })} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Late Mark Rule</span>
                  <select value={profile.lateRule} onChange={(e) => setProfile({ ...profile, lateRule: e.target.value as AttendanceProfile["lateRule"] })} className="w-full fin-input rounded-xl px-3 py-2">
                    <option value="3_halfday">3 Lates = 0.5 Day Cut</option>
                    <option value="3_fullday">3 Lates = 1 Day Cut</option>
                    <option value="fixed_penalty">Fixed Fine Per Late</option>
                    <option value="none">No Deduction</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">OT Rate</span>
                  <select value={profile.otMultiplier} onChange={(e) => setProfile({ ...profile, otMultiplier: Number(e.target.value) })} className="w-full fin-input rounded-xl px-3 py-2">
                    <option value={1}>1.0x</option>
                    <option value={1.5}>1.5x</option>
                    <option value={2}>2.0x</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Fine Per Late (₹)</span>
                  <input type="number" min="0" value={profile.latePenaltyAmount} onChange={(e) => setProfile({ ...profile, latePenaltyAmount: Number(e.target.value || 0) })} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#6E5D4F]">Monthly TDS (₹)</span>
                  <input type="number" min="0" value={profile.tds} onChange={(e) => setProfile({ ...profile, tds: Number(e.target.value || 0) })} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
                </label>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={profile.otEnabled} onChange={(e) => setProfile({ ...profile, otEnabled: e.target.checked })} className="accent-[#5A2F1F]" /> Overtime</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={profile.paidWeekOff} onChange={(e) => setProfile({ ...profile, paidWeekOff: e.target.checked })} className="accent-[#5A2F1F]" /> Paid Week Off</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={profile.pfEnabled} onChange={(e) => setProfile({ ...profile, pfEnabled: e.target.checked })} className="accent-[#5A2F1F]" /> PF ({profile.pfRate}%)</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={profile.esiEnabled} onChange={(e) => setProfile({ ...profile, esiEnabled: e.target.checked })} className="accent-[#5A2F1F]" /> ESI ({profile.esiRate}%)</label>
              </div>
              <button type="submit" className="rounded-full fin-btn-primary px-5 py-2.5 text-xs font-semibold">
                Save &amp; Sync Rules
              </button>
            </form>

            <div className="fin-card p-5 space-y-3 h-fit">
              <h2 className="font-serif-lux text-lg font-semibold">Cloud Sync &amp; Backup</h2>
              <p className="text-xs text-[#6E5D4F]">
                {supabaseReady
                  ? "Connected to Supabase! Every punch and salary record is saved permanently."
                  : "Supabase SQL tables run karke permanent cloud sync chalu karein."}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <button type="button" onClick={downloadJsonBackup} className="rounded-2xl fin-btn-outline p-3.5 text-left font-semibold">
                  Download Backup (.json)
                </button>
                <button type="button" onClick={() => setShowSqlModal(true)} className="rounded-2xl fin-btn-outline p-3.5 text-left font-semibold">
                  View Supabase SQL Setup
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Add Transaction Modal */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1A10]/35 backdrop-blur-[3px] p-3">
          <form onSubmit={handleAddTransaction} className="w-full max-w-md rounded-3xl bg-[#FFFAF2] border border-[#E2D8CB] p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EDE5D9] pb-2.5">
              <h3 className="font-serif-lux text-lg font-semibold">Add Advance / Bonus</h3>
              <button type="button" onClick={() => setTxModalOpen(false)} className="h-8 w-8 rounded-full bg-[#F0E9DF] flex items-center justify-center">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1 block">
                <span className="text-[#6E5D4F]">Type</span>
                <select value={txType} onChange={(e) => setTxType(e.target.value as "advance" | "bonus" | "deduction")} className="w-full fin-input rounded-xl px-3 py-2">
                  <option value="advance">Advance Taken (-)</option>
                  <option value="bonus">Bonus (+)</option>
                  <option value="deduction">Other Cut (-)</option>
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="text-[#6E5D4F]">Amount (₹)</span>
                <input required type="number" min="1" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
              </label>
              <label className="space-y-1 block col-span-2">
                <span className="text-[#6E5D4F]">Reason / Note</span>
                <input required type="text" value={txTitle} onChange={(e) => setTxTitle(e.target.value)} placeholder="e.g. Advance from office" className="w-full fin-input rounded-xl px-3 py-2" />
              </label>
              <label className="space-y-1 block col-span-2">
                <span className="text-[#6E5D4F]">Date</span>
                <input required type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="w-full fin-input rounded-xl px-3 py-2 tabular" />
              </label>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setTxModalOpen(false)} className="flex-1 rounded-full fin-btn-outline py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-full fin-btn-primary py-2 text-xs font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Supabase SQL Modal */}
      {showSqlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A10]/35 backdrop-blur-[3px] p-3">
          <div className="w-full max-w-lg rounded-3xl bg-[#FFFAF2] border border-[#E2D8CB] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-lux text-lg font-semibold">Supabase SQL Setup (1-Time)</h3>
              <button type="button" onClick={() => setShowSqlModal(false)} className="h-8 w-8 rounded-full bg-[#F0E9DF] flex items-center justify-center">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#6E5D4F]">
              Is SQL ko copy karke apne <strong>Supabase Dashboard → SQL Editor</strong> mein paste &amp; Run kar dein, phir page reload karein.
            </p>
            <pre className="rounded-xl bg-[#FAF6EE] border border-[#E2D8CB] p-3 text-[11px] overflow-x-auto max-h-60">{SQL_SETUP_SNIPPET}</pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(SQL_SETUP_SNIPPET);
                  setCopiedSql(true);
                  setTimeout(() => setCopiedSql(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-full fin-btn-primary px-4 py-2 text-xs font-semibold"
              >
                {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSql ? "Copied!" : "Copy SQL"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#3D271A] px-4 py-2 text-xs font-semibold text-[#FFFAF2] shadow-lg">
          {toast}
        </div>
      )}

      <BottomNav active="salary" />
    </div>
  );
}
