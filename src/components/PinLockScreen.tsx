"use client";

import { useState } from "react";
import { Lock, Delete } from "lucide-react";
import type { Lang } from "@/lib/types";
import { getT } from "@/lib/i18n";

interface Props {
  lang: Lang;
  onToggleLang: () => void;
  onUnlocked: () => void;
}

export default function PinLockScreen({ lang, onToggleLang, onUnlocked }: Props) {
  const t = getT(lang);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitPin(code: string) {
    if (code.length !== 4 || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: code }),
      });
      if (!res.ok) {
        setError(t.pinError);
        setPin("");
        return;
      }
      onUnlocked();
    } catch {
      setError(t.pinError);
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  function handleDigit(d: string) {
    if (busy || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError("");
    if (next.length === 4) {
      void submitPin(next);
    }
  }

  function handleBackspace() {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
    setError("");
  }

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <div className="glass-card w-full max-w-sm rounded-3xl p-7 text-center">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="glass-pill px-3 py-1 rounded-full text-xs font-semibold text-slate-700 hover:bg-white transition"
          >
            {lang === "en" ? "EN / Hinglish" : "Hinglish / EN"}
          </button>
        </div>

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md">
          <Lock className="h-6 w-6" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.appName}</h1>
        <p className="mt-1 text-sm text-slate-600">{t.pinSubtitle}</p>

        <div className="my-6 flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-4 w-4 rounded-full border-2 transition-all ${
                pin.length > idx
                  ? "bg-blue-600 border-blue-600 scale-110"
                  : "bg-white/70 border-slate-300"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="mb-4 text-xs font-semibold text-rose-600">{error}</p>
        )}

        <div className="grid grid-cols-3 gap-3">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleDigit(k)}
              disabled={busy}
              className="h-14 rounded-2xl bg-white/85 border border-slate-200/80 text-xl font-semibold text-slate-900 shadow-sm active:scale-95 hover:bg-white transition"
            >
              {k}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit("0")}
            disabled={busy}
            className="h-14 rounded-2xl bg-white/85 border border-slate-200/80 text-xl font-semibold text-slate-900 shadow-sm active:scale-95 hover:bg-white transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            disabled={busy}
            aria-label="Backspace"
            className="h-14 rounded-2xl bg-white/60 border border-slate-200/80 flex items-center justify-center text-slate-700 active:scale-95 hover:bg-white transition"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
