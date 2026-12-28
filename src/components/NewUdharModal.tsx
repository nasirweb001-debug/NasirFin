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
    if (!window.confirm("Kya ye udhar entry delete karni hai?")) return;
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1A10]/35 backdrop-blur-[3px] p-3">
      <div className="w-full max-w-md rounded-3xl bg-[#FFFAF2] border border-[#E2D8CB] shadow-2xl p-5 sm:p-6 text-[#2B1A10]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-serif-lux text-xl font-semibold tracking-tight text-[#2B1A10]">
            {editItem ? "Edit Udhar" : "Naya Udhar"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-[#F0E9DF] hover:bg-[#E5DCD0] flex items-center justify-center text-[#6E5D4F] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#EAE1D5] p-1">
            <button
              type="button"
              onClick={() => setType("lena")}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                type === "lena"
                  ? "bg-[#FFFAF2] text-[#166534] shadow-sm"
                  : "text-[#6E5D4F] hover:text-[#2B1A10]"
              }`}
            >
              Lena Hai (Diya)
            </button>
            <button
              type="button"
              onClick={() => setType("dena")}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                type === "dena"
                  ? "bg-[#5A2F1F] text-[#FFFAF2] shadow-sm"
                  : "text-[#6E5D4F] hover:text-[#2B1A10]"
              }`}
            >
              Dena Hai (Liya)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">
              Person Name
            </label>
            <input
              type="text"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="e.g. Ketan bhai"
              className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">
                Amount (₹)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="20000"
                className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm tabular"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">
                Due Date (optional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm tabular"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">
              Phone / WhatsApp (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9429014688"
              className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6E5D4F] mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Advance for EMI Payment"
              className="w-full rounded-xl fin-input px-3.5 py-2.5 text-sm"
            />
          </div>

          {error && <p className="text-xs font-medium text-[#9F2B2B]">{error}</p>}

          <div className="flex items-center gap-2.5 pt-2">
            {editItem && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center justify-center rounded-full border border-[#E6C9C3] bg-[#F7E9E6] px-3.5 py-2.5 text-sm font-semibold text-[#9F2B2B] hover:bg-[#F0DCD8] disabled:opacity-50 transition"
                title="Delete entry"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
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
              className="flex-1 rounded-full fin-btn-primary py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {saving ? "Saving..." : editItem ? "Update Udhar" : "Save Udhar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
