"use client";

import { useState, useEffect } from "react";
import { Plus, MessageCircle, Wallet } from "lucide-react";
import NewUdharModal from "@/components/NewUdharModal";
import PartPaymentModal, { UdharItem } from "@/components/PartPaymentModal";

export default function UdharPage() {
  const [items, setItems] = useState<UdharItem[]>([]);
  const [filter, setFilter] = useState<"all" | "lena" | "dena" | "settled">("all");
  const [loading, setLoading] = useState(true);
  const [openNew, setOpenNew] = useState(false);
  const [payItem, setPayItem] = useState<UdharItem | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/udhar");
      const data = await res.json();
      if (Array.isArray(data)) setItems(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const totalLena = items
    .filter((i) => i.type === "lena" && i.status === "pending")
    .reduce((sum, i) => sum + (Number(i.amount) - Number(i.paid_amount || 0)), 0);

  const totalDena = items
    .filter((i) => i.type === "dena" && i.status === "pending")
    .reduce((sum, i) => sum + (Number(i.amount) - Number(i.paid_amount || 0)), 0);

  const net = totalLena - totalDena;

  const filtered = items.filter((i) => {
    if (filter === "all") return i.status === "pending";
    if (filter === "settled") return i.status === "settled";
    return i.type === filter && i.status === "pending";
  });

  function formatINR(n: number) {
    return "₹" + Number(n || 0).toLocaleString("en-IN");
  }

  function whatsappLink(item: UdharItem) {
    const rem = Number(item.amount) - Number(item.paid_amount || 0);
    const msg =
      item.type === "lena"
        ? `Namaste ${item.person_name}, yaad dilane ke liye message kar raha hoon — aapka ${formatINR(rem)} baki hai.`
        : `Namaste ${item.person_name}, mera ${formatINR(rem)} baki hai, jaldi hi clear kar dunga.`;
    const phoneClean = (item.phone || "").replace(/\D/g, "");
    const base = phoneClean ? `https://wa.me/91${phoneClean}` : "https://wa.me/";
    return `${base}?text=${encodeURIComponent(msg)}`;
  }

  return (
    <main className="min-h-screen bg-[#f4f6f9] p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Udhar Ledger</h1>
          <p className="text-xs text-slate-500">Lena / Dena & Part Payment Tracker</p>
        </div>
        <button
          onClick={() => setOpenNew(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-slate-800 transition"
        >
          <Plus className="h-4 w-4" />
          Naya Udhar
        </button>
      </div>

      {/* Dark Summary Card */}
      <section className="rounded-3xl bg-[#0f172a] p-5 sm:p-6 text-white shadow-xl">
        <div className="text-xs uppercase tracking-wider text-slate-400">Net Udhar Balance</div>
        <div className={`mt-1 text-3xl sm:text-4xl font-extrabold ${net >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
          {net >= 0 ? "+" : "-"}{formatINR(Math.abs(net))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Lena Hai (Wapas Aayega)</div>
            <div className="text-lg font-bold text-emerald-400 mt-0.5">{formatINR(totalLena)}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Dena Hai (Dena Baki)</div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">{formatINR(totalDena)}</div>
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ["all", "Active"],
            ["lena", "Lena Hai"],
            ["dena", "Dena Hai"],
            ["settled", "Settled"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              filter === key
                ? "bg-slate-900 text-white shadow"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      <section className="space-y-3">
        {loading ? (
          <div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 border border-slate-200">
            Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl bg-white p-8 text-center text-sm text-slate-500 border border-slate-200">
            Is category mein koi udhar entry nahi hai.
          </div>
        ) : (
          filtered.map((item) => {
            const total = Number(item.amount);
            const paid = Number(item.paid_amount || 0);
            const rem = Math.max(0, total - paid);
            const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

            return (
              <div
                key={item.id}
                className="rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-200/80 p-4 sm:p-5 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{item.person_name}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                          item.type === "lena"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {item.type === "lena" ? "Lena Hai" : "Dena Hai"}
                      </span>
                    </div>
                    {item.due_date && (
                      <div className="text-xs text-slate-500 mt-0.5">Due: {item.due_date}</div>
                    )}
                    {item.notes && <div className="text-xs text-slate-600 mt-1">{item.notes}</div>}
                  </div>
                  <div className="text-right">
                    <div className="text-base font-extrabold text-slate-900">{formatINR(rem)}</div>
                    <div className="text-[11px] text-slate-500">
                      of {formatINR(total)}
                    </div>
                  </div>
                </div>

                {/* Part Payment Progress Bar */}
                {paid > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Paid: {formatINR(paid)}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  {item.status === "pending" ? (
                    <button
                      onClick={() => setPayItem(item)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Add Payment
                    </button>
                  ) : (
                    <span className="rounded-full bg-emerald-50 text-emerald-700 px-3 py-1 text-xs font-bold">
                      Settled ✓
                    </span>
                  )}

                  <a
                    href={whatsappLink(item)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                    WhatsApp
                  </a>
                </div>
              </div>
            );
          })
        )}
      </section>

      <NewUdharModal open={openNew} onClose={() => setOpenNew(false)} onCreated={loadData} />
      <PartPaymentModal item={payItem} onClose={() => setPayItem(null)} onSaved={loadData} />
    </main>
  );
}
