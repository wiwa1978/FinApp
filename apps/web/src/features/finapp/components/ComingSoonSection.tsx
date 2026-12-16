"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { useApp } from "./AppProvider";

interface ComingSoonSectionProps {
  title: string;
  description: string;
  issueNumber: number;
}

export function ComingSoonSection({
  title,
  description,
  issueNumber,
}: ComingSoonSectionProps) {
  const { messages } = useApp();

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {title}
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 dark:border-[var(--app-accent)]/30 dark:bg-[var(--app-accent-soft)] dark:text-[var(--app-accent-text)]">
            <Sparkles className="h-3 w-3" />
            {messages.comingSoonPages.phaseBadge} · #{issueNumber}
          </span>
        </div>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          {description}
        </p>
      </div>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-8 text-center dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {messages.taxesHub.comingInPhase}
        </p>
      </div>
    </div>
  );
}
