"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import type { UdharItem } from "@/lib/types";
import { getLocalTodayIso } from "@/lib/format";

export type { UdharItem };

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
      const rem = Math.max(0, Number(item.amount) - Number(item.paid_amount || 0));
      setAmount(String(rem));
      setPaidDate(getLocalTodayIso());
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1A10]/35 backdrop-blur-[3px] p-3">
      <div className="w-full max-w-md rounded-3xl border border-[#E2D8CB] bg-[#FFFAF2] p-5 sm:p-6 shadow-2xl text-[#2B1A10]">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-serif-lux text-xl font-semibold text-[#2B1A10]">Add Payment</h2>
            <p className="text-xs text-[#6E5D4F]">{item.person_name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-[#F0E9DF] flex items-center justify-center text-[#6E5D4F] hover:bg-[#E5DCD0] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] p-3 text-center mb-4">
          <div>
            <div className="text-[11px] text-[#6E5D4F]">Total</div>
            <div className="text-sm font-bold tabular text-[#2B1A10]">₹{total.toLocaleString("en-IN")}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E5D4F]">Paid</div>
            <div className="text-sm font-bold tabular text-[#166534]">₹{paid.toLocaleString("en-IN")}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E5D4F]">Baki</div>
            <div className="text-sm font-bold tabular text-[#9F2B2B]">₹{remaining.toLocaleString("en-IN")}</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[#6E5D4F]">Payment Amount (₹)</label>
              <button
                type="button"
                onClick={() => setAmount(String(remaining))}
                className="text-[11px] font-bold text-[#9A7020] hover:underline"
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
              className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">Date</label>
            <input
              required
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">Note (optional)</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. GPay part payment"
              className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm"
            />
          </div>

          {error && <p className="text-xs font-semibold text-[#9F2B2B]">{error}</p>}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-full fin-btn-outline py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-full fin-btn-primary py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {saving ? "..." : "Save Payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
