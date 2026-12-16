"use client";

import React from "react";
import { Check, Edit2, Plus, Trash2 } from "lucide-react";
import type { TaxpayerRecord } from "@/features/finapp/lib/serviceTypes";

interface TaxpayersSettingsSectionProps {
  taxpayers: TaxpayerRecord[];
  editingTaxpayerId: string | null;
  editingTaxpayerName: string;
  newTaxpayerName: string;
  cardClass: string;
  inputClass: string;
  labels: {
    taxpayersSection: string;
    saveButton: string;
    cancelButton: string;
    defaultBadge: string;
    editButton: string;
    addTaxpayerPlaceholder: string;
    addTaxpayerButton: string;
  };
  onStartEdit: (id: string, name: string) => void;
  onCancelEdit: () => void;
  onChangeEditingName: (name: string) => void;
  onChangeNewName: (name: string) => void;
  onRenameTaxpayer: (id: string) => Promise<void>;
  onDeleteTaxpayer: (id: string) => Promise<void>;
  onAddTaxpayer: (e: React.FormEvent) => Promise<void>;
}

export function TaxpayersSettingsSection({
  taxpayers,
  editingTaxpayerId,
  editingTaxpayerName,
  newTaxpayerName,
  cardClass,
  inputClass,
  labels,
  onStartEdit,
  onCancelEdit,
  onChangeEditingName,
  onChangeNewName,
  onRenameTaxpayer,
  onDeleteTaxpayer,
  onAddTaxpayer,
}: TaxpayersSettingsSectionProps) {
  return (
    <section id="belastingplichtigen" className="scroll-mt-20 space-y-2.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {labels.taxpayersSection}
      </div>
      <div className={cardClass}>
        <div className="space-y-2">
          {taxpayers.map((tp) => (
            <div
              key={tp.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]"
            >
              {editingTaxpayerId === tp.id ? (
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={editingTaxpayerName}
                    onChange={(e) => onChangeEditingName(e.target.value)}
                    className={`w-full max-w-xs ${inputClass}`}
                  />
                  <button
                    type="button"
                    onClick={() => void onRenameTaxpayer(tp.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {labels.saveButton}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-[var(--app-border)]"
                  >
                    {labels.cancelButton}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {tp.name}
                  </span>
                  {tp.isDefault && (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-300">
                      {labels.defaultBadge}
                    </span>
                  )}
                </div>
              )}

              {editingTaxpayerId !== tp.id && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStartEdit(tp.id, tp.name)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
                  >
                    <Edit2 className="h-3 w-3" />
                    {labels.editButton}
                  </button>
                  {taxpayers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void onDeleteTaxpayer(tp.id)}
                      className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => void onAddTaxpayer(e)}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            value={newTaxpayerName}
            onChange={(e) => onChangeNewName(e.target.value)}
            placeholder={labels.addTaxpayerPlaceholder}
            className={`w-full max-w-xs ${inputClass}`}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{labels.addTaxpayerButton}</span>
          </button>
        </form>
      </div>
    </section>
  );
}
