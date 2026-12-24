"use client";

import { useState } from "react";
import { X, FileDown, Calendar, CheckCircle2, RefreshCw } from "lucide-react";
import type { Installment, Lang, LoanWithInstallments } from "@/lib/types";
import { getT } from "@/lib/i18n";
import { formatINR, formatShortDate } from "@/lib/format";
import { downloadLoanPdf } from "@/lib/pdf";

interface Props {
  loan: LoanWithInstallments | null;
  lang: Lang;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export default function LoanDetailsModal({
  loan,
  lang,
  onClose,
  onRefresh,
  onToast,
}: Props) {
  const t = getT(lang);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  if (!loan) return null;

  const pct =
    loan.logged_installments > 0
      ? Math.round((loan.paid_count / loan.logged_installments) * 100)
      : 0;

  async function savePaidDate(emi: Installment, newDate: string) {
    if (!newDate) return;
    setBusyId(emi.id);
    try {
      const res = await fetch(`/api/installments/${emi.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_paid: true, paid_date: newDate }),
      });
      if (!res.ok) throw new Error("Failed");
      setEditingId(null);
      await onRefresh();
      onToast("Paid date updated ✓");
    } catch {
      onToast("Failed to update paid date");
    } finally {
      setBusyId(null);
    }
  }

  async function markUndo(emi: Installment) {
    setBusyId(emi.id);
    try {
      const res = await fetch(`/api/installments/${emi.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_paid: false, paid_date: null }),
      });
      if (!res.ok) throw new Error("Failed");
      await onRefresh();
      onToast("Marked Pending");
    } catch {
      onToast("Failed to update");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSyncDueDates() {
    if (!loan) return;
    setSyncing(true);
    try {
      const res = await fetch(`/api/loans/${loan.id}/sync-paid-dates`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed");
      await onRefresh();
      onToast("Paid dates matched to due dates ✓");
    } catch {
      onToast("Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 backdrop-blur-sm p-2 sm:p-4">
      <div className="glass-card w-full max-w-2xl rounded-3xl p-4 sm:p-6 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/70">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">{t.loanDetails}</p>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">{loan.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {loan.group_tag} {loan.lender ? `• ${loan.lender}` : ""} •{" "}
              <span className={loan.status === "Closed" ? "text-emerald-700 font-semibold" : "text-blue-700 font-semibold"}>
                {loan.status === "Closed" ? t.statusClosed : t.statusActive}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadLoanPdf(loan)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <FileDown className="h-3.5 w-3.5" />
              {t.downloadPdf}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-full bg-white/80 flex items-center justify-center text-slate-700 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto pt-4 space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-white/75 border border-slate-200/70 p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-500">{t.totalAmount}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{formatINR(loan.total_amount)}</p>
            </div>
            <div className="rounded-2xl bg-white/75 border border-slate-200/70 p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-500">{t.emiAmount}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{formatINR(loan.emi_amount)}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/70 p-3">
              <p className="text-[10px] font-semibold uppercase text-emerald-700">{t.paid}</p>
              <p className="mt-0.5 text-sm font-bold text-emerald-700">{formatINR(loan.paid_amount)}</p>
            </div>
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/70 p-3">
              <p className="text-[10px] font-semibold uppercase text-amber-700">{t.pending}</p>
              <p className="mt-0.5 text-sm font-bold text-amber-700">{formatINR(loan.pending_amount)}</p>
            </div>
          </div>

          {/* Meta details */}
          <div className="rounded-2xl bg-white/70 border border-slate-200/70 p-3.5 text-xs text-slate-700 space-y-2">
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <span><strong>{t.startDate}:</strong> {formatShortDate(loan.start_date)}</span>
              <span><strong>{t.nextDue}:</strong> {formatShortDate(loan.next_due_date)}</span>
              <span><strong>{t.completed}:</strong> {loan.paid_count}/{loan.logged_installments} ({pct}%)</span>
              {loan.closed_date && (
                <span><strong>{t.closedDate}:</strong> {formatShortDate(loan.closed_date)}</span>
              )}
            </div>
            {loan.notes && (
              <p className="text-slate-600"><strong>{t.notes}:</strong> {loan.notes}</p>
            )}
            <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Quick sync button for past paid EMIs */}
          {loan.paid_count > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-blue-50/70 border border-blue-200/60 px-3.5 py-2.5">
              <p className="text-[11px] text-blue-900 font-medium">
                {lang === "hi"
                  ? "Kya purani paid EMIs ki date wrong (aaj ki) dikh rahi hai? Ek tap mein due date se match karein:"
                  : "Want to reset paid dates of already-paid EMIs to their original due dates?"}
              </p>
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncDueDates}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white shrink-0 hover:bg-blue-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                {t.syncDueDates}
              </button>
            </div>
          )}

          {/* Full Installment List with Editable Paid Date */}
          <div className="rounded-2xl bg-white/75 border border-slate-200/70 overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-3.5 py-2 bg-slate-100/80 text-[10px] font-bold uppercase tracking-wide text-slate-500">
              <span className="col-span-4">{t.dueDateLabel}</span>
              <span className="col-span-4">{t.paidDateLabel}</span>
              <span className="col-span-4 text-right">{t.emiAmount}</span>
            </div>
            <div className="divide-y divide-slate-200/60">
              {loan.installments.map((emi) => {
                const isEditing = editingId === emi.id;
                return (
                  <div key={emi.id} className="px-3.5 py-2.5 text-xs">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4">
                        <span className="font-bold text-slate-900">#{emi.sr_no}</span>{" "}
                        <span className="text-slate-600">{formatShortDate(emi.due_date)}</span>
                      </div>

                      <div className="col-span-4">
                        {emi.is_paid ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(isEditing ? null : emi.id);
                              setDraftDate(emi.paid_date || emi.due_date);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <Calendar className="h-3 w-3" />
                            {formatShortDate(emi.paid_date)}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>

                      <div className="col-span-4 flex items-center justify-end gap-1.5">
                        <span className="font-bold text-slate-900">{formatINR(emi.amount)}</span>
                        {emi.is_paid ? (
                          <button
                            type="button"
                            disabled={busyId === emi.id}
                            onClick={() => markUndo(emi)}
                            className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200"
                          >
                            {t.markPending}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(isEditing ? null : emi.id);
                              setDraftDate(emi.due_date);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-slate-800"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {t.markPaid}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-2 pt-2 border-t border-dashed border-slate-200 flex flex-wrap items-center gap-2">
                        <label className="text-[11px] font-semibold text-slate-600">{t.editPaidDate}:</label>
                        <input
                          type="date"
                          value={draftDate}
                          onChange={(e) => setDraftDate(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setDraftDate(emi.due_date)}
                          className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Due Date
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftDate(new Date().toISOString().split("T")[0])}
                          className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => savePaidDate(emi, draftDate)}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          {t.saveDate}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
