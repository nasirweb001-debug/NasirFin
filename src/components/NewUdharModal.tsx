"use client";

import { useState, useEffect } from "react";
import { X, Trash2 } from "lucide-react";

export interface EditableUdhar {
  id: string;
  type: "lena" | "dena";
  person_name: string;
  amount: number;
  due_date?: string | null;
  phone?: string | null;
  notes?: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  editItem?: EditableUdhar | null;
}

export default function NewUdharModal({ open, onClose, onSaved, editItem }: Props) {
  const [type, setType] = useState<"lena" | "dena">("lena");
  const [personName, setPersonName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editItem) {
      setType(editItem.type === "dena" ? "dena" : "lena");
      setPersonName(editItem.person_name || "");
      setAmount(String(editItem.amount ?? ""));
      setDueDate(editItem.due_date ? String(editItem.due_date).slice(0, 10) : "");
      setPhone(editItem.phone || "");
      setNotes(editItem.notes || "");
    } else {
      setType("lena");
      setPersonName("");
      setAmount("");
      setDueDate("");
      setPhone("");
      setNotes("");
    }
    setError("");
  }, [editItem, open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!personName.trim() || !amount || Number(amount) <= 0) {
      setError("Naam aur sahi amount dalein.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        ...(editItem ? { id: editItem.id } : {}),
        type,
        person_name: personName.trim(),
        amount: Number(amount),
        due_date: dueDate || null,
        phone: phone.trim() || null,
        notes: notes.trim() || null,
      };

      const res = await fetch("/api/udhar", {
        method: editItem ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save nahi ho saka");

      onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error aa gaya");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editItem) return;
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/udhar?id=${editItem.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete nahi ho saka");
      onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Delete error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-md p-4">
      <div className="w-full max-w-md rounded-3xl bg-white/90 backdrop-blur-xl border border-white/80 shadow-2xl p-6 text-slate-900">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            {editItem ? "Edit Udhar" : "Naya Udhar"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setType("lena")}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                type === "lena"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Lena Hai (Diya)
            </button>
            <button
              type="button"
              onClick={() => setType("dena")}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                type === "dena"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Dena Hai (Liya)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Person Name
            </label>
            <input
              type="text"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="e.g. Ketan bhai"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (₹)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="20000"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Due Date (optional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Phone / WhatsApp (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9429014688"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Advance for EMI Payment"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex items-center gap-2.5 pt-2">
            {editItem && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-100 disabled:opacity-50 transition"
                title="Delete entry"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-[#0b1120] py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
            >
              {saving ? "Saving..." : editItem ? "Update Udhar" : "Save Udhar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
