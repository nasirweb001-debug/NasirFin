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
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(res.status === 429 && data.error ? data.error : t.pinError);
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
    <div className="min-h-dvh flex items-center justify-center p-5">
      <div className="fin-card w-full max-w-[350px] p-7 text-center">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="fin-pill px-3 py-1 rounded-full text-[11px] font-semibold transition"
          >
            {lang === "en" ? "EN" : "HI"}
          </button>
        </div>

        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FBF8F1] to-[#EADBC0] border border-[#CEBFA9] text-[#5A2F1F] shadow-sm">
          <Lock className="h-5 w-5" />
        </div>

        <h1 className="font-serif-lux text-2xl font-semibold tracking-tight text-[#2B1A10]">{t.appName}</h1>
        <p className="mt-1 text-xs font-medium text-[#6E5D4F]">{t.pinSubtitle}</p>

        <div className="my-7 flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                pin.length > idx
                  ? "bg-[#5A2F1F] scale-110"
                  : "bg-[#E2D8CB]"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="mb-4 text-xs font-semibold text-[#9F2B2B]">{error}</p>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleDigit(k)}
              disabled={busy}
              className="tabular h-14 rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] text-xl font-semibold text-[#2B1A10] active:scale-95 active:bg-[#EAE1D5] hover:bg-[#F2ECE2] transition"
            >
              {k}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit("0")}
            disabled={busy}
            className="tabular h-14 rounded-2xl bg-[#FAF6EE] border border-[#E2D8CB] text-xl font-semibold text-[#2B1A10] active:scale-95 active:bg-[#EAE1D5] hover:bg-[#F2ECE2] transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            disabled={busy}
            aria-label="Backspace"
            className="h-14 rounded-2xl flex items-center justify-center text-[#6E5D4F] active:scale-95 hover:bg-[#FAF6EE] hover:text-[#2B1A10] transition"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
