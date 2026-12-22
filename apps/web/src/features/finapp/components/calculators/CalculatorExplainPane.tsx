"use client";

import React, { useState } from "react";
import { BookOpen, Calculator, Info, SlidersHorizontal, X } from "lucide-react";

export interface CalculatorExplainItem {
  label: string;
  value: string;
  detail?: string;
}

export interface CalculatorExplanation {
  summary: string;
  inputs: CalculatorExplainItem[];
  calculations: CalculatorExplainItem[];
  note?: string;
}

export function CalculatorExplainLayout({
  isNl,
  explanation,
  children,
}: {
  isNl: boolean;
  explanation: CalculatorExplanation;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/20"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{isNl ? "Live Cijferuitleg" : "Live Numbers Explained"}</span>
          <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium">
            {isNl ? "Actuele data" : "Live Data"}
          </span>
        </button>
      </div>

      <div className="min-w-0">{children}</div>

      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-background/60 backdrop-blur-[1px] transition-opacity duration-300 ${
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* Slide-in right drawer */}
      <aside
        aria-label={isNl ? "Live Cijferuitleg" : "Live Numbers Explained"}
        aria-hidden={!open}
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-[420px] flex-col border-l border-border bg-card/95 p-5 text-card-foreground shadow-2xl backdrop-blur-md transition-transform duration-300 ease-in-out ${
          open ? "translate-x-0" : "pointer-events-none translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0 text-primary" />
            <h2 className="truncate text-sm font-semibold text-foreground">
              {isNl ? "Live Cijferuitleg" : "Live Numbers Explained"}
            </h2>
            <span className="hidden shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary sm:inline-flex">
              {isNl ? "Actuele data" : "Live Data"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={isNl ? "Sluiten" : "Close"}
            className="rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {explanation.summary}
          </p>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <SlidersHorizontal className="h-3 w-3" />
              <span>{isNl ? "Gebruikte invoer" : "Inputs used"}</span>
            </div>
            <dl className="space-y-2">
              {explanation.inputs.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-muted/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="font-medium text-muted-foreground">
                      {item.label}
                    </dt>
                    <dd className="shrink-0 font-mono font-semibold text-foreground">
                      {item.value}
                    </dd>
                  </div>
                  {item.detail && (
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {item.detail}
                    </p>
                  )}
                </div>
              ))}
            </dl>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Calculator className="h-3 w-3" />
              <span>{isNl ? "Hoe het berekend is" : "How it's calculated"}</span>
            </div>
            <dl className="space-y-2">
              {explanation.calculations.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="font-medium text-foreground">
                      {item.label}
                    </dt>
                    <dd className="shrink-0 font-mono font-semibold text-primary">
                      {item.value}
                    </dd>
                  </div>
                  {item.detail && (
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {item.detail}
                    </p>
                  )}
                </div>
              ))}
            </dl>
          </div>

          {explanation.note && (
            <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-[11px] leading-snug text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{explanation.note}</span>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
