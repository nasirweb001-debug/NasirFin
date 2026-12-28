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
  Pencil,
} from "lucide-react";
import type { Installment, Lang, LoanWithInstallments } from "@/lib/types";
import { getT } from "@/lib/i18n";
import { formatINR, formatShortDate, getLocalTodayIso } from "@/lib/format";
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

  const [editMetaOpen, setEditMetaOpen] = useState(false);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaGroup, setMetaGroup] = useState("Personal");
  const [metaLender, setMetaLender] = useState("");
  const [metaNotes, setMetaNotes] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  if (!loan) return null;

  const pct =
    loan.logged_installments > 0
      ? Math.round((loan.paid_count / loan.logged_installments) * 100)
      : 0;

  function openMetaEdit() {
    if (!loan) return;
    setMetaTitle(loan.title);
    setMetaGroup(loan.group_tag || "Personal");
    setMetaLender(loan.lender || "");
    setMetaNotes(loan.notes || "");
    setEditMetaOpen(true);
  }

  async function saveLoanMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!loan || !metaTitle.trim()) return;
    setSavingMeta(true);
    try {
      const res = await fetch(`/api/loans/${loan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: metaTitle.trim(),
          group_tag: metaGroup.trim() || "Personal",
          lender: metaLender.trim() || null,
          notes: metaNotes.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      setEditMetaOpen(false);
      await onRefresh();
      onToast("Loan updated");
    } catch {
      onToast("Failed to update loan");
    } finally {
      setSavingMeta(false);
    }
  }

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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1A10]/35 backdrop-blur-[3px] p-0 sm:p-4">
      <div className="bg-[#FFFAF2] w-full max-w-2xl rounded-t-[28px] sm:rounded-[28px] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-[#E2D8CB] text-[#2B1A10]">
        {/* Top Bar */}
        <div className="px-5 pt-5 pb-4 border-b border-[#E2D8CB] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  loan.status === "Closed" ? "bg-[#166534]" : "bg-[#5A2F1F]"
                }`}
              />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7020]">
                {loan.group_tag}{loan.lender ? ` · ${loan.lender}` : ""}
              </span>
            </div>
            <h2 className="mt-1 font-serif-lux text-xl font-semibold tracking-tight text-[#2B1A10] truncate">
              {loan.title}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openMetaEdit}
              aria-label="Edit Loan"
              className="h-9 px-3 rounded-full bg-[#F0E9DF] flex items-center gap-1 text-xs font-semibold text-[#5A2F1F] hover:bg-[#E5DCD0] transition"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="h-9 w-9 rounded-full bg-[#F0E9DF] flex items-center justify-center text-[#6E5D4F] hover:bg-[#E5DCD0] hover:text-[#2B1A10] transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-5 space-y-5">
          {editMetaOpen && (
            <form onSubmit={saveLoanMeta} className="rounded-2xl bg-[#FAF6EE] border border-[#CEBFA9] p-4 space-y-3 text-xs">
              <div className="font-semibold text-[#5A2F1F]">Edit Loan Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  placeholder="Loan Title"
                  className="fin-input rounded-xl px-3 py-2"
                />
                <input
                  value={metaGroup}
                  onChange={(e) => setMetaGroup(e.target.value)}
                  placeholder="Group Tag"
                  className="fin-input rounded-xl px-3 py-2"
                />
                <input
                  value={metaLender}
                  onChange={(e) => setMetaLender(e.target.value)}
                  placeholder="Lender (optional)"
                  className="fin-input rounded-xl px-3 py-2"
                />
                <input
                  value={metaNotes}
                  onChange={(e) => setMetaNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  className="fin-input rounded-xl px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditMetaOpen(false)}
                  className="px-3.5 py-1.5 rounded-full fin-btn-outline text-xs font-semibold"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="px-4 py-1.5 rounded-full fin-btn-primary text-xs font-semibold disabled:opacity-50"
                >
                  {savingMeta ? "..." : "Save Changes"}
                </button>
              </div>
            </form>
          )}

          {/* Warm Champagne Summary Card (Fixed contrast!) */}
          <div className="fin-hero p-5 text-[#2B1A10]">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7020]">
                  {t.pending}
                </p>
                <p className="tabular font-serif-lux mt-1 text-3xl font-semibold tracking-tight text-[#2B1A10]">
                  {formatINR(loan.pending_amount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#6E5D4F]">{t.completed}</p>
                <p className="tabular text-lg font-bold text-[#166534]">{pct}%</p>
              </div>
            </div>

            <div className="mt-4 h-2 w-full rounded-full bg-[#E2D8CB] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9A7020] to-[#5A2F1F] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 pt-3 border-t border-[#CEBFA9]/60 text-xs">
              <div>
                <p className="text-[#6E5D4F] text-[10px] uppercase tracking-wider">{t.totalAmount}</p>
                <p className="tabular font-semibold mt-0.5 text-[#2B1A10]">{formatINR(loan.total_amount)}</p>
              </div>
              <div>
                <p className="text-[#6E5D4F] text-[10px] uppercase tracking-wider">{t.emiAmount}</p>
                <p className="tabular font-semibold mt-0.5 text-[#2B1A10]">{formatINR(loan.emi_amount)}</p>
              </div>
              <div>
                <p className="text-[#6E5D4F] text-[10px] uppercase tracking-wider">{t.paid}</p>
                <p className="tabular font-semibold mt-0.5 text-[#166534]">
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
              className="flex items-center justify-center gap-1.5 rounded-full fin-btn-primary py-2.5 px-3 text-xs font-semibold"
            >
              <FileDown className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="flex items-center justify-center gap-1.5 rounded-full fin-btn-outline py-2.5 px-3 text-xs font-semibold"
            >
              <Share2 className="h-3.5 w-3.5 text-[#166534]" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => onToggleStatus(loan.id, loan.status === "Closed" ? "Active" : "Closed")}
              className="flex items-center justify-center gap-1.5 rounded-full fin-btn-outline py-2.5 px-3 text-xs font-semibold"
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
              className="flex items-center justify-center gap-1.5 rounded-full bg-[#F7E9E6] border border-[#E6C9C3] py-2.5 px-3 text-xs font-semibold text-[#9F2B2B] hover:bg-[#F0DCD8] transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.deleteLoan}
            </button>
          </div>

          {/* Meta Line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5D4F] px-1">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{t.startDate}: <strong className="text-[#2B1A10] tabular">{formatShortDate(loan.start_date)}</strong></span>
              <span>{t.nextDue}: <strong className="text-[#2B1A10] tabular">{formatShortDate(loan.next_due_date)}</strong></span>
              {loan.closed_date && (
                <span>{t.closedDate}: <strong className="text-[#166534] tabular">{formatShortDate(loan.closed_date)}</strong></span>
              )}
            </div>
            {loan.paid_count > 0 && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncDueDates}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A2F1F] hover:underline underline-offset-2 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                {t.syncDueDates}
              </button>
            )}
          </div>

          {loan.notes && (
            <div className="rounded-xl bg-[#FAF6EE] border border-[#E2D8CB] px-3.5 py-2.5 text-xs text-[#6E5D4F]">
              <strong className="text-[#2B1A10]">{t.notes}:</strong> {loan.notes}
            </div>
          )}

          {/* Banking Ledger Table */}
          <div className="rounded-2xl border border-[#E2D8CB] overflow-hidden bg-[#FFFAF2]">
            <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-[#F2ECE2] text-[10px] font-bold uppercase tracking-wider text-[#6E5D4F]">
              <span className="col-span-4">{t.dueDateLabel}</span>
              <span className="col-span-4">{t.paidDateLabel}</span>
              <span className="col-span-4 text-right">{t.emiAmount}</span>
            </div>
            <div className="divide-y divide-[#EDE5D9]">
              {loan.installments.map((emi) => {
                const isEditing = editingId === emi.id;
                return (
                  <div key={emi.id} className="px-4 py-2.5 text-xs">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4 tabular">
                        <span className="font-semibold text-[#8C7A6B] mr-1.5">#{emi.sr_no}</span>
                        <span className="font-medium text-[#2B1A10]">{formatShortDate(emi.due_date)}</span>
                      </div>

                      <div className="col-span-4">
                        {emi.is_paid ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(isEditing ? null : emi.id);
                              setDraftDate(emi.paid_date || emi.due_date);
                            }}
                            className="tabular inline-flex items-center gap-1 text-[11px] font-semibold text-[#166534] hover:underline"
                          >
                            <Calendar className="h-3 w-3 opacity-75" />
                            {formatShortDate(emi.paid_date)}
                          </button>
                        ) : (
                          <span className="text-[#B8AB9C]">—</span>
                        )}
                      </div>

                      <div className="col-span-4 flex items-center justify-end gap-2">
                        <span className="tabular font-semibold text-[#2B1A10]">{formatINR(emi.amount)}</span>
                        {emi.is_paid ? (
                          <button
                            type="button"
                            disabled={busyId === emi.id}
                            onClick={() => markUndo(emi)}
                            className="text-[11px] font-semibold text-[#8C7A6B] hover:text-[#9F2B2B] transition"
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
                            className="rounded-full fin-btn-primary px-3 py-1 text-[11px] font-semibold"
                          >
                            {t.markPaid}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#FAF6EE] border border-[#E2D8CB] p-2">
                        <input
                          type="date"
                          value={draftDate}
                          onChange={(e) => setDraftDate(e.target.value)}
                          className="tabular fin-input rounded-lg px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setDraftDate(emi.due_date)}
                          className="rounded-lg fin-btn-outline px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Due
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftDate(getLocalTodayIso())}
                          className="rounded-lg fin-btn-outline px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          disabled={busyId === emi.id}
                          onClick={() => savePaidDate(emi, draftDate)}
                          className="rounded-lg bg-[#166534] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90"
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
