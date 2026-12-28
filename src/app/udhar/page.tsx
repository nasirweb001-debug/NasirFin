"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { Plus, MessageCircle, Wallet, Pencil, FileText, X, Trash2 } from "lucide-react";
import type { Lang, UdharItem } from "@/lib/types";
import NewUdharModal from "@/components/NewUdharModal";
import PartPaymentModal from "@/components/PartPaymentModal";
import PinLockScreen from "@/components/PinLockScreen";
import BottomNav from "@/components/BottomNav";

function getPayments(item: UdharItem) {
  if (Array.isArray(item.udhar_payments)) return item.udhar_payments;
  if (Array.isArray(item.payments)) return item.payments;
  return [];
}

function getPaid(item: UdharItem): number {
  const paidFromField = Number(item.paid_amount ?? 0);
  const paidFromList = getPayments(item).reduce(
    (sum, pay) => sum + Number(pay.amount || 0),
    0
  );
  return Math.max(paidFromField, paidFromList);
}

function getRemaining(item: UdharItem): number {
  if (typeof item.remaining_amount === "number") return item.remaining_amount;
  const total = Number(item.amount || 0);
  return Math.max(0, total - getPaid(item));
}

export default function UdharPage() {
  const [authState, setAuthState] = useState<"checking" | "locked" | "open">("checking");
  const [lang, setLang] = useState<Lang>("hi");
  const [items, setItems] = useState<UdharItem[]>([]);
  const [filter, setFilter] = useState<"all" | "lena" | "dena" | "settled">("all");
  const [loading, setLoading] = useState(true);
  const [openNew, setOpenNew] = useState(false);
  const [editItem, setEditItem] = useState<UdharItem | null>(null);
  const [payItem, setPayItem] = useState<UdharItem | null>(null);
  const [detailPersonKey, setDetailPersonKey] = useState<string | null>(null);
  const [deletingPayId, setDeletingPayId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedLang = localStorage.getItem("nasirfin_lang");
      if (savedLang === "en" || savedLang === "hi") setLang(savedLang);
    } catch {
      // ignore
    }
    void checkAuth();
  }, []);

  async function checkAuth() {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      if (data.authenticated) {
        setAuthState("open");
        await loadData();
      } else {
        setAuthState("locked");
      }
    } catch {
      setAuthState("locked");
    }
  }

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/udhar", { cache: "no-store" });
      if (res.status === 401) {
        setAuthState("locked");
        return;
      }
      const data = await res.json();
      if (Array.isArray(data)) setItems(data);
    } finally {
      setLoading(false);
    }
  }

  async function handleUndoPayment(paymentId: string) {
    if (!window.confirm("Kya ye payment undo karna hai?")) return;
    setDeletingPayId(paymentId);
    try {
      const res = await fetch(`/api/udhar/payment?id=${paymentId}`, { method: "DELETE" });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setDeletingPayId(null);
    }
  }

  if (authState === "checking") {
    return (
      <div className="min-h-dvh p-4 sm:p-8 max-w-lg mx-auto space-y-4">
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-40 rounded-[26px]" />
        <div className="skeleton h-28 rounded-2xl" />
      </div>
    );
  }

  if (authState === "locked") {
    return (
      <PinLockScreen
        lang={lang}
        onToggleLang={() => {
          const next = lang === "en" ? "hi" : "en";
          setLang(next);
          try { localStorage.setItem("nasirfin_lang", next); } catch { /* ignore */ }
        }}
        onUnlocked={() => {
          setAuthState("open");
          void loadData();
        }}
      />
    );
  }

  const totalLena = items
    .filter((i) => i.type === "lena")
    .reduce((sum, i) => sum + getRemaining(i), 0);

  const totalDena = items
    .filter((i) => i.type === "dena")
    .reduce((sum, i) => sum + getRemaining(i), 0);

  const net = totalLena - totalDena;

  const groupedByPerson = (list: UdharItem[]) => {
    const map = new Map<string, UdharItem[]>();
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
    } catch {
      return d;
    }
  };

  const filtered = items.filter((item) => {
    const rem = getRemaining(item);
    if (filter === "settled") return rem <= 0;
    if (rem <= 0) return false;
    if (filter === "lena") return item.type === "lena";
    if (filter === "dena") return item.type === "dena";
    return true;
  });

  function openWhatsApp(item: UdharItem, totalRem: number) {
    const phone = (item.phone || "").replace(/\D/g, "");
    const num = phone.length === 10 ? `91${phone}` : phone;
    const msg =
      item.type === "lena"
        ? `Namaste ${item.person_name}, yaad dilane ke liye message: ₹${totalRem.toLocaleString("en-IN")} udhar baki hai.${item.due_date ? ` Due date: ${item.due_date}.` : ""}`
        : `Namaste ${item.person_name}, mera ₹${totalRem.toLocaleString("en-IN")} udhar baki hai.`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  const detailEntries = detailPersonKey
    ? items.filter((it) => (it.person_name || "").trim().toLowerCase() === detailPersonKey)
    : [];
  const detailLead = detailEntries[0] ?? null;

  return (
    <div className="min-h-dvh pb-28 text-[#2B1A10]">
      <header className="sticky top-0 z-30 fin-header px-4 py-3">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FBF8F1] to-[#EADBC0] border border-[#CEBFA9] text-xs font-extrabold tracking-tight text-[#5A2F1F] shadow-sm">
              NF
            </div>
            <div className="leading-tight">
              <div className="font-serif-lux text-base font-semibold tracking-tight text-[#2B1A10]">NasirFin</div>
              <div className="text-[11px] font-medium text-[#6E5D4F]">Udhar Ledger</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditItem(null);
              setOpenNew(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full fin-btn-primary px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            Naya Udhar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-5 space-y-5">
        <div className="fin-hero p-6">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A7020]">
            Net Udhar Balance
          </div>
          <div className={`font-serif-lux tabular mt-1 text-3xl font-semibold tracking-tight ${net >= 0 ? "text-[#166534]" : "text-[#9F2B2B]"}`}>
            {net >= 0 ? "+" : "-"}₹{Math.abs(net).toLocaleString("en-IN")}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#CEBFA9]/70 pt-4">
            <div className="rounded-2xl bg-[#FFFAF2]/70 border border-[#E2D8CB] p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E5D4F]">
                Lena Hai (Wapas Aayega)
              </div>
              <div className="tabular mt-0.5 text-lg font-bold text-[#166534]">
                ₹{totalLena.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FFFAF2]/70 border border-[#E2D8CB] p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E5D4F]">
                Dena Hai (Dena Baki)
              </div>
              <div className="tabular mt-0.5 text-lg font-bold text-[#B45309]">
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
                filter === key ? "fin-pill-active" : "fin-pill"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="fin-card p-8 text-center text-sm text-[#6E5D4F]">
            Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div className="fin-card p-8 text-center text-sm text-[#6E5D4F]">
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
              const firstPayable = group.find((g) => getRemaining(g) > 0) || item;
              const personKey = (item.person_name || "").trim().toLowerCase();

              return (
                <div key={item.id} className="fin-card fin-card-hover p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-bold text-[#2B1A10]">
                          {item.person_name}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            item.type === "lena"
                              ? "bg-[#E7F3EB] text-[#166534] border border-[#C6E1CF]"
                              : "bg-[#F7E9E6] text-[#9F2B2B] border border-[#E6C9C3]"
                          }`}
                        >
                          {item.type === "lena" ? "Lena Hai" : "Dena Hai"}
                        </span>
                        {entryCount > 1 && (
                          <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#EFE7DA] text-[#5A2F1F]">
                            {entryCount} entries
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-[#6E5D4F]">
                        Kab liya: {formatEntryDate(item.created_at) || "—"}
                        {item.due_date ? ` · Due: ${item.due_date}` : ""}
                      </p>
                      {item.notes && (
                        <div className="mt-0.5 text-xs text-[#6E5D4F] truncate">
                          {item.notes}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="tabular text-lg font-bold text-[#2B1A10]">
                        ₹{rem.toLocaleString("en-IN")}
                      </div>
                      <div className="tabular text-[11px] text-[#6E5D4F]">
                        of ₹{totalAmt.toLocaleString("en-IN")}
                        {paid > 0 ? ` · ₹${paid.toLocaleString("en-IN")} paid` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {rem > 0 && (
                      <button
                        type="button"
                        onClick={() => setPayItem(firstPayable)}
                        className="inline-flex items-center gap-1.5 rounded-full fin-btn-primary px-4 py-2 text-xs font-semibold"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Add Payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailPersonKey(personKey)}
                      className="inline-flex items-center gap-1.5 rounded-full fin-btn-outline px-4 py-2 text-xs font-semibold"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#9A7020]" />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => openWhatsApp(item, rem)}
                      className="inline-flex items-center gap-1.5 rounded-full fin-btn-outline px-4 py-2 text-xs font-semibold"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#166534]" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditItem(item);
                        setOpenNew(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full fin-btn-outline px-4 py-2 text-xs font-semibold"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#6E5D4F]" />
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

      {detailLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1A10]/35 backdrop-blur-[3px] p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#FFFAF2] border border-[#E2D8CB] shadow-2xl p-6 text-[#2B1A10] max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-serif-lux text-xl font-semibold text-[#2B1A10]">
                  {detailLead.person_name}
                </h2>
                <span
                  className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    detailLead.type === "lena"
                      ? "bg-[#E7F3EB] text-[#166534]"
                      : "bg-[#F7E9E6] text-[#9F2B2B]"
                  }`}
                >
                  {detailLead.type === "lena" ? "Lena Hai" : "Dena Hai"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailPersonKey(null)}
                className="h-9 w-9 rounded-full bg-[#F0E9DF] hover:bg-[#E5DCD0] flex items-center justify-center text-[#6E5D4F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const sumTotal = detailEntries.reduce((s, g) => s + Number(g.amount || 0), 0);
              const sumPaid = detailEntries.reduce((s, g) => s + getPaid(g), 0);
              const sumRem = detailEntries.reduce((s, g) => s + getRemaining(g), 0);
              const allPays = detailEntries.flatMap((g) => getPayments(g));
              return (
                <>
                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] p-3 text-center mb-4">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-[#6E5D4F]">Total</div>
                      <div className="tabular text-sm font-bold text-[#2B1A10]">
                        ₹{sumTotal.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-[#6E5D4F]">Paid</div>
                      <div className="tabular text-sm font-bold text-[#166534]">
                        ₹{sumPaid.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-[#6E5D4F]">Baki</div>
                      <div className="tabular text-sm font-bold text-[#9F2B2B]">
                        ₹{sumRem.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  {detailLead.phone && (
                    <div className="text-xs text-[#6E5D4F] mb-3">
                      <strong className="text-[#2B1A10]">Phone:</strong> {detailLead.phone}
                    </div>
                  )}

                  <div className="space-y-2 mb-4 pb-3 border-b border-[#EDE5D9]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#6E5D4F]">
                      Saari Entries ({detailEntries.length})
                    </div>
                    {detailEntries.map((g) => {
                      const gRem = getRemaining(g);
                      return (
                        <div key={g.id} className="rounded-xl bg-[#FAF6EE] border border-[#E2D8CB] p-3 text-xs flex justify-between items-center gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#2B1A10]">
                              {g.type === "lena" ? "Lena Hai" : "Dena Hai"} · ₹{Number(g.amount || 0).toLocaleString("en-IN")}
                            </div>
                            <div className="text-[11px] text-[#6E5D4F]">
                              {g.created_at ? `Date: ${formatEntryDate(g.created_at)}` : ""}
                              {g.due_date ? ` · Due: ${g.due_date}` : ""}
                            </div>
                            {g.notes && <div className="text-[11px] text-[#6E5D4F] mt-0.5">{g.notes}</div>}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <div className="tabular font-bold text-[#2B1A10]">₹{gRem.toLocaleString("en-IN")}</div>
                              <div className="text-[10px] text-[#6E5D4F]">baki</div>
                            </div>
                            {gRem > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailPersonKey(null);
                                  setPayItem(g);
                                }}
                                className="rounded-full fin-btn-primary px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Pay
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E5D4F] mb-2">
                      Payment History
                    </h3>
                    {allPays.length === 0 ? (
                      <div className="rounded-xl bg-[#FAF6EE] p-4 text-center text-xs text-[#6E5D4F]">
                        Abhi tak koi part payment add nahi hua hai.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {allPays.map((pay, idx) => (
                          <div
                            key={pay.id || idx}
                            className="flex items-center justify-between rounded-xl border border-[#E2D8CB] bg-[#FAF6EE] px-3.5 py-2.5"
                          >
                            <div>
                              <div className="text-xs font-semibold text-[#2B1A10]">
                                {pay.paid_date || (pay.created_at ? String(pay.created_at).slice(0, 10) : "Payment")}
                              </div>
                              {pay.note && <div className="text-[11px] text-[#6E5D4F]">{pay.note}</div>}
                            </div>
                            <div className="flex items-center gap-2.5">
                              <div className="tabular text-sm font-bold text-[#166534]">
                                +₹{Number(pay.amount || 0).toLocaleString("en-IN")}
                              </div>
                              {pay.id && (
                                <button
                                  type="button"
                                  disabled={deletingPayId === pay.id}
                                  onClick={() => handleUndoPayment(pay.id)}
                                  title="Undo Payment"
                                  className="p-1 rounded-full text-[#8C7A6B] hover:text-[#9F2B2B] hover:bg-[#F7E9E6] transition"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            <button
              type="button"
              onClick={() => setDetailPersonKey(null)}
              className="mt-5 w-full rounded-full fin-btn-primary py-2.5 text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <BottomNav active="udhar" />
    </div>
  );
}
