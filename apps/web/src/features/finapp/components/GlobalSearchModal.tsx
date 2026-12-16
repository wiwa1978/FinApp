"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";
import { useApp } from "./AppProvider";
import type { InstrumentMarketView } from "@/features/finapp/lib/serviceTypes";
import { formatEur } from "@product/contracts";

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const router = useRouter();
  const { messages, hideAmounts } = useApp();
  const [query, setQuery] = useState("");
  const [instruments, setInstruments] = useState<InstrumentMarketView[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 20);
    setLoading(true);
    finappFetch("/api/instruments", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { instruments: [] }))
      .then((data: { instruments?: InstrumentMarketView[] }) => {
        setInstruments(data.instruments ?? []);
      })
      .catch(() => setInstruments([]))
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return instruments.slice(0, 8);
    return instruments
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.isin.toLowerCase().includes(q) ||
          (item.ticker ?? "").toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [instruments, query]);

  if (!open) return null;

  const handleSelect = (q: string) => {
    onClose();
    router.push(`/beleggingen?q=${encodeURIComponent(q)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={messages.shell.searchModalTitle}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-[var(--app-border)]">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) {
                handleSelect(query.trim());
              }
            }}
            placeholder={messages.shell.searchPlaceholder}
            className="w-full bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder-slate-500"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {messages.shell.searchOwnedHeading}
          </div>

          {loading ? (
            <div className="px-3 py-6 text-center text-xs text-slate-400">
              ...
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {messages.shell.searchNoResults}
            </div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((item) => (
                <button
                  key={item.isin}
                  type="button"
                  onClick={() => handleSelect(item.isin)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-[var(--app-surface-elevated)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{item.isin}</span>
                      {item.ticker && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{item.ticker}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-right">
                    {item.currentPriceEur != null && (
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {hideAmounts ? "€ ••••" : formatEur(item.currentPriceEur)}
                      </span>
                    )}
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-400">
          <span>{messages.shell.searchModalHint}</span>
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
            ESC
          </kbd>
        </div>
      </div>
    </div>
  );
}
