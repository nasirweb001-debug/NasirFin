"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import type { Lang } from "@/lib/types";
import { getT } from "@/lib/i18n";

interface Props {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  onCreated: () => void;
}

export default function NewLoanModal({ open, lang, onClose, onCreated }: Props) {
  const t = getT(lang);
  const [title, setTitle] = useState("");
  const [groupTag, setGroupTag] = useState("Personal");
  const [lender, setLender] = useState("");
  const [emiAmount, setEmiAmount] = useState("");
  const [installments, setInstallments] = useState("12");
  const [firstDueDate, setFirstDueDate] = useState("");
  const [alreadyPaid, setAlreadyPaid] = useState("0");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open && !firstDueDate) {
      setFirstDueDate(new Date().toISOString().split("T")[0]);
    }
  }, [open, firstDueDate]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          group_tag: groupTag,
          lender: lender || null,
          emi_amount: Number(emiAmount),
          total_installments: Number(installments),
          first_due_date: firstDueDate,
          already_paid: Number(alreadyPaid || 0),
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create loan");
        return;
      }
      setTitle("");
      setLender("");
      setEmiAmount("");
      setInstallments("12");
      setAlreadyPaid("0");
      setNotes("");
      onCreated();
      onClose();
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 backdrop-blur-md p-3">
      <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white/92 backdrop-blur-2xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto shadow-2xl text-slate-900">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">{t.newLoan}</h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-slate-900/5 border border-slate-900/10 flex items-center justify-center text-slate-700 hover:bg-slate-900/10 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.loanTitle}</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Slice loan EMI"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.groupTag}</label>
              <select
                value={groupTag}
                onChange={(e) => setGroupTag(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value="Personal">Personal</option>
                <option value="Sayar H.">Sayar H.</option>
                <option value="Family">Family</option>
                <option value="Business">Business</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.lender}</label>
              <input
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                placeholder="Slice / KreditBee"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.emiAmount}</label>
              <input
                required
                type="number"
                step="0.01"
                min="1"
                value={emiAmount}
                onChange={(e) => setEmiAmount(e.target.value)}
                placeholder="3612"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.installments}</label>
              <input
                required
                type="number"
                min="1"
                max="240"
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.firstDueDate}</label>
              <input
                required
                type="date"
                value={firstDueDate}
                onChange={(e) => setFirstDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.alreadyPaid}</label>
              <input
                type="number"
                min="0"
                max={installments}
                value={alreadyPaid}
                onChange={(e) => setAlreadyPaid(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t.notes}</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-2xl bg-slate-900 py-2.5 text-sm font-semibold text-white shadow hover:bg-slate-800 disabled:opacity-60 transition"
            >
              {saving ? "..." : t.saveLoan}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
