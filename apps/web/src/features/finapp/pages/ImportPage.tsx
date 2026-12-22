"use client";

import { Link } from "@/i18n/navigation";
import { ArrowLeft } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { ImportPanel } from "@/features/finapp/components/import/ImportPanel";

export default function ImportPage() {
  const { messages } = useApp();
  const t = messages.importFlow;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {t.heading}
          </h1>
          <p className="mt-1 text-xs text-slate-400">{t.subheading}</p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[var(--app-surface)] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t.backButton}</span>
        </Link>
      </div>

      <ImportPanel redirectOnSuccess />
    </div>
  );
}
