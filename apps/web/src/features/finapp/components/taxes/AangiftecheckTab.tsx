"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  FileDown,
  Info,
  ShieldAlert,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { AangiftecheckResult, AuditCheckItem } from "@product/core";

export function AangiftecheckTab({ pdfHref }: { pdfHref: string }) {
  const { activeTaxpayerId, selectedTaxYear, locale, messages } = useApp();
  const isNl = locale === "nl";
  const [audit, setAudit] = useState<AangiftecheckResult | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ year: String(selectedTaxYear) });
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    finappFetch(`/api/taxes/overview?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { auditCheck?: AangiftecheckResult } | null) => {
        setAudit(json?.auditCheck ?? null);
      });
  }, [activeTaxpayerId, selectedTaxYear]);

  if (!audit) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
        ...
      </div>
    );
  }

  const attentionItems = audit.items.filter((i) => i.severity !== "ok");
  const okItems = audit.items.filter((i) => i.severity === "ok");

  const renderItem = (item: AuditCheckItem) => {
    const Icon =
      item.severity === "ok"
        ? CheckCircle2
        : item.severity === "action"
          ? ShieldAlert
          : item.severity === "warning"
            ? AlertTriangle
            : Info;

    const iconTone =
      item.severity === "ok"
        ? "text-emerald-500"
        : item.severity === "action"
          ? "text-rose-500"
          : item.severity === "warning"
            ? "text-amber-500"
            : "text-blue-500";

    const actionLabel =
      item.actionHref === "/settings"
        ? isNl
          ? "Naar Instellingen"
          : "Go to Settings"
        : isNl
          ? "Bekijken"
          : "Review";

    return (
      <div
        key={item.id}
        className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconTone}`} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isNl ? item.titleNl : item.titleEn}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {isNl ? item.detailNl : item.detailEn}
          </p>
          {item.actionHref && (
            <div className="mt-3">
              <Link
                href={item.actionHref}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
              >
                <span>{actionLabel}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      {/* Eyebrow */}
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {isNl
          ? `AANGIFTE ${selectedTaxYear + 1} · INKOMSTEN ${selectedTaxYear}`
          : `TAX RETURN ${selectedTaxYear + 1} · INCOME ${selectedTaxYear}`}
      </div>

      {/* Heading */}
      <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
        {audit.attentionCount > 0
          ? isNl
            ? `${audit.attentionCount} ${audit.attentionCount === 1 ? "punt" : "punten"} om na te kijken`
            : `${audit.attentionCount} ${audit.attentionCount === 1 ? "item" : "items"} to review`
          : isNl
            ? "Alles in orde om aan te geven"
            : "Ready to file"}
      </h2>

      <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        {isNl
          ? `${messages.app.title} loopt je gegevens na voor je belastingaangifte: wat de cijfers fout kan maken, en wat je zelf moet invullen.`
          : `${messages.app.title} reviews your data for your tax return: what could distort the numbers, and what you need to fill in yourself.`}
      </p>

      <div className="mt-4">
        <a
          href={pdfHref}
          download
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span>
            {isNl
              ? "Download je aangiftedossier (PDF)"
              : "Download your tax dossier (PDF)"}
          </span>
        </a>
      </div>

      {attentionItems.length > 0 && (
        <div className="mt-6 border-t border-slate-200 pt-5 dark:border-[var(--app-border)]">
          <div className="mb-3 text-xs font-medium text-slate-400">
            {isNl ? "Na te kijken" : "To review"}
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {attentionItems.map(renderItem)}
          </div>
        </div>
      )}

      {okItems.length > 0 && (
        <div className="mt-6 border-t border-slate-200 pt-5 dark:border-[var(--app-border)]">
          <div className="mb-3 text-xs font-medium text-slate-400">
            {isNl ? "In orde" : "Verified"}
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {okItems.map(renderItem)}
          </div>
        </div>
      )}

      <p className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-400 dark:border-[var(--app-border)]">
        {isNl
          ? `${messages.app.title} kijkt enkel na wat je zelf invoerde. De attesten van je bank of broker blijven de officiële bron. Geen fiscaal advies.`
          : `${messages.app.title} only checks what you entered yourself. Your bank or broker statements remain the official source. Not tax advice.`}
      </p>
    </section>
  );
}
