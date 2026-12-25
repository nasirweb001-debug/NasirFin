"use client";

import { useState, useEffect } from "react";
import { Plus, MessageCircle, Wallet, Pencil, FileText, X } from "lucide-react";
import NewUdharModal from "@/components/NewUdharModal";
import PartPaymentModal, { UdharItem } from "@/components/PartPaymentModal";

function getPayments(item: any): any[] {
  if (Array.isArray(item.udhar_payments)) return item.udhar_payments;
  if (Array.isArray(item.payments)) return item.payments;
  return [];
}

function getPaid(item: any): number {
  const paidFromField = Number(item.paid_amount ?? 0);
  const paidFromList = getPayments(item).reduce(
    (sum: number, pay: any) => sum + Number(pay.amount || 0),
    0
  );
  return Math.max(paidFromField, paidFromList);
}

function getRemaining(item: any): number {
  if (typeof item.remaining_amount === "number") return item.remaining_amount;
  const total = Number(item.amount || 0);
  return Math.max(0, total - getPaid(item));
}

export default function UdharPage() {
  const [items, setItems] = useState<UdharItem[]>([]);
  const [filter, setFilter] = useState<"all" | "lena" | "dena" | "settled">("all");
  const [loading, setLoading] = useState(true);
  const [openNew, setOpenNew] = useState(false);
  const [editItem, setEditItem] = useState<UdharItem | null>(null);
  const [payItem, setPayItem] = useState<UdharItem | null>(null);
  const [detailItem, setDetailItem] = useState<any | null>(null);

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
    .filter((i) => i.type === "lena")
    .reduce((sum, i) => sum + getRemaining(i), 0);

  const totalDena = items
    .filter((i) => i.type === "dena")
    .reduce((sum, i) => sum + getRemaining(i), 0);

  const net = totalLena - totalDena;

  const groupedByPerson = (list: typeof items) => {
    const map = new Map<string, typeof items>();
    list.forEach((it) => {
      const key = (it.person_name || "").trim().toLowerCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    });
    return Array.from(map.values());
  };

  const formatEntryDate = (d?: string | null) => {
    if (!d) return "";
    try {
      return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    } catch { return d; }
  };

  const filtered = items.filter((item) => {
    const rem = getRemaining(item);
    if (filter === "settled") return rem <= 0;
    if (rem <= 0) return false;
    if (filter === "lena") return item.type === "lena";
    if (filter === "dena") return item.type === "dena";
    return true;
  });

  function openWhatsApp(item: UdharItem) {
    const rem = getRemaining(item);
    const phone = (item.phone || "").replace(/\D/g, "");
    const num = phone.length === 10 ? `91${phone}` : phone;
    const msg =
      item.type === "lena"
        ? `Namaste ${item.person_name}, yaad dilane ke liye message: ₹${rem.toLocaleString("en-IN")} udhar baki hai.${item.due_date ? ` Due date: ${item.due_date}.` : ""}`
        : `Namaste ${item.person_name}, mera ₹${rem.toLocaleString("en-IN")} udhar baki hai.`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank");
  }

  return (
    <div className="min-h-screen text-slate-900">
      <header className="sticky top-0 z-30 border-b border-white/70 bg-white/50 backdrop-blur-2xl shadow-sm">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3 sm:px-6">
          <a href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0b1120] text-xs font-extrabold tracking-tight text-white">
              NF
            </div>
            <div className="leading-tight">
              <div className="text-[15px] font-bold tracking-tight text-[#0b1120]">NasirFin</div>
              <div className="text-[10px] font-medium text-slate-400">EMI & Udhar Ledger</div>
            </div>
          </a>

          <nav className="hidden sm:flex items-center gap-0.5 rounded-full bg-slate-100 p-1">
            <a href="/" className="px-4 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-900 transition">Home</a>
            <a href="/" className="px-4 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-900 transition">Loans</a>
            <a href="/" className="px-4 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-900 transition">Closed</a>
            <a href="/" className="px-4 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-900 transition">Excel</a>
            <a href="/udhar" className="px-4 py-1.5 rounded-full text-xs font-semibold bg-white text-[#0b1120] shadow-sm transition">Udhar</a>
          </nav>

          <button
            type="button"
            onClick={() => {
              setEditItem(null);
              setOpenNew(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Naya Udhar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-6 sm:px-6 space-y-5">
        <div className="rounded-3xl liquid-glass-dark p-6 text-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Net Udhar Balance
          </div>
          <div className={`mt-1 text-3xl font-bold tracking-tight ${net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {net >= 0 ? "+" : "-"}₹{Math.abs(net).toLocaleString("en-IN")}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-200/80 pt-4">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Lena Hai (Wapas Aayega)
              </div>
              <div className="mt-0.5 text-lg font-bold text-emerald-600">
                ₹{totalLena.toLocaleString("en-IN")}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Dena Hai (Dena Baki)
              </div>
              <div className="mt-0.5 text-lg font-bold text-amber-600">
                ₹{totalDena.toLocaleString("en-IN")}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? "bg-blue-600 text-white shadow-md"
                  : "liquid-pill text-slate-700 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-3xl liquid-glass p-8 text-center text-sm text-slate-500">
            Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl liquid-glass p-8 text-center text-sm text-slate-600">
            Is category mein koi udhar entry nahi hai.
          </div>
        ) : (
          <div className="space-y-3">
            {groupedByPerson(filtered).map((group) => {
              const item = group[0];
              const rem = group.reduce((acc, g) => acc + getRemaining(g), 0);
              const paid = group.reduce((acc, g) => acc + getPaid(g), 0);
              const totalAmt = group.reduce((acc, g) => acc + Number(g.amount || 0), 0);
              const entryCount = group.length;
              return (
                <div
                  key={item.id}
                  className="rounded-3xl liquid-glass p-5 transition hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold text-slate-900">
                          {item.person_name}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            item.type === "lena"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {item.type === "lena" ? "Lena Hai" : "Dena Hai"}
                        </span>
                      </div>
                      {item.due_date && (
                        <div className="mt-1 text-xs text-slate-500">
                          Due: {item.due_date}
                        </div>
                      )}
                      {item.notes && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          {item.notes}
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#7A6B5D]">
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  <span>Kab liya: {new Date((item as any).created_at || (item as any).date || Date.now()).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</span>
                </p>
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="text-lg font-bold text-slate-900">
                        ₹{rem.toLocaleString("en-IN")}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        of ₹{Number(item.amount).toLocaleString("en-IN")}
                        {paid > 0 ? ` · ₹${paid.toLocaleString("en-IN")} paid` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {rem > 0 && (
                      <button
                        type="button"
                        onClick={() => setPayItem(item)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm transition"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Add Payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <FileText className="h-3.5 w-3.5 text-blue-600" />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => openWhatsApp(item)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditItem(item);
                        setOpenNew(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <Pencil className="h-3.5 w-3.5 text-slate-600" />
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <NewUdharModal
        open={openNew}
        editItem={editItem}
        onClose={() => {
          setOpenNew(false);
          setEditItem(null);
        }}
        onSaved={loadData}
      />

      {payItem && (
        <PartPaymentModal
          item={payItem}
          onClose={() => setPayItem(null)}
          onSaved={loadData}
        />
      )}

      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-md p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white/95 backdrop-blur-xl border border-white shadow-2xl p-6 text-slate-900 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {detailItem.person_name}
                </h2>
                <span
                  className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    detailItem.type === "lena"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {detailItem.type === "lena" ? "Lena Hai" : "Dena Hai"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 border border-slate-200/70 p-3 text-center mb-4">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Total</div>
                <div className="text-sm font-bold text-slate-900">
                  ₹{Number(detailItem.amount || 0).toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Paid</div>
                <div className="text-sm font-bold text-emerald-600">
                  ₹{getPaid(detailItem).toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Baki</div>
                <div className="text-sm font-bold text-rose-600">
                  ₹{getRemaining(detailItem).toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-slate-600 mb-4 border-b border-slate-200/70 pb-3">
              {detailItem.phone && <div><strong className="text-slate-800">Phone:</strong> {detailItem.phone}</div>}
              {(() => {
                const samePerson = items.filter(
                  (it) => (it.person_name || "").trim().toLowerCase() === (detailItem.person_name || "").trim().toLowerCase()
                );
                if (samePerson.length <= 1) return null;
                return (
                  <div className="mt-3 pt-2 border-t border-slate-200/70 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Saari Entries ({samePerson.length})
                    </div>
                    {samePerson.map((g) => (
                      <div key={g.id} className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-2.5 text-xs flex justify-between items-start gap-2">
                        <div>
                          <div className="font-semibold text-slate-800">
                            {g.type === "lena" ? "Lena Hai" : "Dena Hai"} · ₹{Number(g.amount || 0).toLocaleString("en-IN")}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {(g as any).created_at ? `Date: ${formatEntryDate((g as any).created_at)}` : ""}
                            {g.due_date ? ` · Due: ${g.due_date}` : ""}
                          </div>
                          {(g as any).note && <div className="text-[11px] text-slate-600 mt-0.5">{(g as any).note}</div>}
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-slate-900">₹{getRemaining(g).toLocaleString("en-IN")}</div>
                          <div className="text-[10px] text-slate-500">baki</div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
              {detailItem.due_date && <div><strong className="text-slate-800">Due Date:</strong> {detailItem.due_date}</div>}
              {detailItem.notes && <div><strong className="text-slate-800">Notes:</strong> {detailItem.notes}</div>}
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Payment History
              </h3>
              {getPayments(detailItem).length === 0 ? (
                <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  Abhi tak koi part payment add nahi hua hai.
                </div>
              ) : (
                <div className="space-y-2">
                  {getPayments(detailItem).map((pay: any, idx: number) => (
                    <div
                      key={pay.id || idx}
                      className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-800">
                          {pay.paid_date || pay.date || (pay.created_at ? String(pay.created_at).slice(0, 10) : "Payment")}
                        </div>
                        {pay.note && <div className="text-[11px] text-slate-500">{pay.note}</div>}
                      </div>
                      <div className="text-sm font-bold text-emerald-600">
                        +₹{Number(pay.amount || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDetailItem(null)}
              className="mt-5 w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
            >
              Close
            </button>
          </div>
        </div>
      )}
    
      {/* Floating Bottom Pill Navigation */}
      <nav className="fin-bottom-nav">
        <a href="/" className="flex flex-col items-center gap-0.5 px-3 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          <span>Home</span>
        </a>
        <a href="/" className="flex flex-col items-center gap-0.5 px-3 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
          <span>Loans</span>
        </a>
        <a href="/" className="flex flex-col items-center gap-0.5 px-3 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <span>Closed</span>
        </a>
        <a href="/" className="flex flex-col items-center gap-0.5 px-3 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/></svg>
          <span>Excel</span>
        </a>
        <a href="/udhar" className="active flex flex-col items-center gap-0.5 px-3 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2"/><path d="M2 9.1C2.6 10.6 4.2 11 5.5 11"/></svg>
          <span>Udhar</span>
        </a>
      </nav>
    </div>
  );
}
