"use client";

import { useState } from "react";
import {
  X,
  FileDown,
  Calendar,
  RefreshCw,
  Share2,
  Trash2,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";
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
  onToggleStatus: (id: string, status: "Active" | "Closed") => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export default function LoanDetailsModal({
  loan,
  lang,
  onClose,
  onRefresh,
  onToast,
  onToggleStatus,
  onDelete,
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
      onToast("Paid date saved");
    } catch {
      onToast("Failed to update date");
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
      onToast("Paid dates matched to due dates");
    } catch {
      onToast("Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  function handleWhatsAppShare() {
    if (!loan) return;
    const msg = [
      `*NasirFin — ${loan.title}*`,
      `Group: ${loan.group_tag}${loan.lender ? ` (${loan.lender})` : ""}`,
      `Status: ${loan.status}`,
      `Total: ${formatINR(loan.total_amount)}`,
      `Paid: ${formatINR(loan.paid_amount)} (${loan.paid_count}/${loan.logged_installments} EMIs)`,
      `Pending: ${formatINR(loan.pending_amount)}`,
      loan.next_due_date ? `Next Due: ${formatShortDate(loan.next_due_date)}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 backdrop-blur-[4px] p-0 sm:p-4">
      <div className="bg-white w-full max-w-2xl rounded-t-[28px] sm:rounded-[28px] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200/80">
        {/* Top Bar */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  loan.status === "Closed" ? "bg-emerald-500" : "bg-slate-900"
                }`}
              />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {loan.group_tag}{loan.lender ? ` · ${loan.lender}` : ""}
              </span>
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#0b1120] truncate">
              {loan.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 hover:text-slate-900 shrink-0 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-5 space-y-5">
          {/* Dark Compact Summary Card */}
          <div className="fin-hero rounded-2xl p-5 text-white">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {t.pending}
                </p>
                <p className="tabular mt-1 text-3xl font-bold tracking-tight">
                  {formatINR(loan.pending_amount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-400">{t.completed}</p>
                <p className="tabular text-lg font-bold">{pct}%</p>
              </div>
            </div>

            <div className="mt-4 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-slate-400 text-[10px] uppercase tracking-wider">{t.totalAmount}</p>
                <p className="tabular font-semibold mt-0.5">{formatINR(loan.total_amount)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px] uppercase tracking-wider">{t.emiAmount}</p>
                <p className="tabular font-semibold mt-0.5">{formatINR(loan.emi_amount)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px] uppercase tracking-wider">{t.paid}</p>
                <p className="tabular font-semibold mt-0.5 text-emerald-300">
                  {loan.paid_count}/{loan.logged_installments}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => downloadLoanPdf(loan)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0b1120] py-2.5 px-3 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              <FileDown className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-200 transition"
            >
              <Share2 className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => onToggleStatus(loan.id, loan.status === "Closed" ? "Active" : "Closed")}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-200 transition"
            >
              {loan.status === "Closed" ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.reopenLoan}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t.closeLoan}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={async () => {
                await onDelete(loan.id);
                onClose();
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 py-2.5 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-100 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.deleteLoan}
            </button>
          </div>

          {/* Meta Line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{t.startDate}: <strong className="text-slate-800 tabular">{formatShortDate(loan.start_date)}</strong></span>
              <span>{t.nextDue}: <strong className="text-slate-800 tabular">{formatShortDate(loan.next_due_date)}</strong></span>
              {loan.closed_date && (
                <span>{t.closedDate}: <strong className="text-emerald-700 tabular">{formatShortDate(loan.closed_date)}</strong></span>
              )}
            </div>
            {loan.paid_count > 0 && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncDueDates}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#0b1120] underline underline-offset-2 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                {t.syncDueDates}
              </button>
            )}
          </div>

          {loan.notes && (
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2.5 text-xs text-slate-600">
              <strong className="text-slate-800">{t.notes}:</strong> {loan.notes}
            </div>
          )}

          {/* Clean Banking Ledger Table */}
          <div className="rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <span className="col-span-4">{t.dueDateLabel}</span>
              <span className="col-span-4">{t.paidDateLabel}</span>
              <span className="col-span-4 text-right">{t.emiAmount}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {loan.installments.map((emi) => {
                const isEditing = editingId === emi.id;
                return (
                  <div key={emi.id} className="px-4 py-2.5 text-xs">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4 tabular">
                        <span className="font-semibold text-slate-400 mr-1.5">#{emi.sr_no}</span>
                        <span className="font-medium text-slate-800">{formatShortDate(emi.due_date)}</span>
                      </div>

                      <div className="col-span-4">
                        {emi.is_paid ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(isEditing ? null : emi.id);
                              setDraftDate(emi.paid_date || emi.due_date);
                            }}
                            className="tabular inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <Calendar className="h-3 w-3 opacity-70" />
                            {formatShortDate(emi.paid_date)}
                          </button>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </div>

                      <div className="col-span-4 flex items-center justify-end gap-2">
                        <span className="tabular font-semibold text-[#0b1120]">{formatINR(emi.amount)}</span>
                        {emi.is_paid ? (
                          <button
                            type="button"
                            disabled={busyId === emi.id}
                            onClick={() => markUndo(emi)}
                            className="text-[10px] font-semibold text-slate-400 hover:text-rose-600 transition"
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
                            className="rounded-lg bg-[#0b1120] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-slate-800"
                          >
                            {t.markPaid}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200/70 p-2">
                        <input
                          type="date"
                          value={draftDate}
                          onChange={(e) => setDraftDate(e.target.value)}
                          className="tabular rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                        />
                        <button
                          type="button"
                          onClick={() => setDraftDate(emi.due_date)}
                          className="rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700"
                        >
                          Due
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftDate(new Date().toISOString().split("T")[0])}
                          className="rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => savePaidDate(emi, draftDate)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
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
