"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";

export interface UdharItem {
  id: string;
  person_name: string;
  phone?: string | null;
  type: "lena" | "dena";
  amount: number;
  paid_amount: number;
  due_date?: string | null;
  status: "pending" | "settled";
  notes?: string | null;
}

interface Props {
  item: UdharItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function PartPaymentModal({ item, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState("");
  const [paidDate, setPaidDate] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (item) {
      const rem = Number(item.amount) - Number(item.paid_amount || 0);
      setAmount(String(rem));
      setPaidDate(new Date().toISOString().split("T")[0]);
      setNote("");
      setError("");
    }
  }, [item]);

  if (!item) return null;

  const total = Number(item.amount);
  const paid = Number(item.paid_amount || 0);
  const remaining = Math.max(0, total - paid);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/udhar/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          udhar_id: item.id,
          amount: Number(amount),
          paid_date: paidDate,
          note: note || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Payment add nahi hua");
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 backdrop-blur-md p-3">
      <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white/92 backdrop-blur-2xl p-5 sm:p-6 shadow-2xl text-slate-900">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Add Payment</h2>
            <p className="text-xs text-slate-500">{item.person_name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-slate-900/5 border border-slate-900/10 flex items-center justify-center text-slate-700 hover:bg-slate-900/10 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary pill */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-900/5 border border-slate-900/10 p-3 text-center mb-4">
          <div>
            <div className="text-[11px] text-slate-500">Total</div>
            <div className="text-sm font-bold text-slate-900">₹{total.toLocaleString("en-IN")}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Paid</div>
            <div className="text-sm font-bold text-emerald-600">₹{paid.toLocaleString("en-IN")}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Baki</div>
            <div className="text-sm font-bold text-rose-600">₹{remaining.toLocaleString("en-IN")}</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">Payment Amount (₹)</label>
              <button
                type="button"
                onClick={() => setAmount(String(remaining))}
                className="text-[11px] font-bold text-blue-600 hover:underline"
              >
                Full (₹{remaining.toLocaleString("en-IN")})
              </button>
            </div>
            <input
              required
              type="number"
              step="0.01"
              min="1"
              max={remaining}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
            <input
              required
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Note (optional)</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. GPay part payment"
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-2xl bg-slate-900 py-2.5 text-sm font-semibold text-white shadow hover:bg-slate-800 disabled:opacity-60 transition"
            >
              {saving ? "..." : "Save Payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
