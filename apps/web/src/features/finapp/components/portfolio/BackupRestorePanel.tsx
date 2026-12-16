"use client";

import { finappFetch, finappApiUrl } from "@/features/finapp/lib/api";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Trash2,
  Upload,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  ResetDatabaseSummary,
  RestoreBackupSummary,
} from "@/features/finapp/lib/serviceTypes";

interface BackupRestorePanelProps {
  onRestored?: () => Promise<void> | void;
}

export function BackupRestorePanel({ onRestored }: BackupRestorePanelProps) {
  const { accounts, locale, messages, refresh } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [pendingJsonText, setPendingJsonText] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [selectedResetScope, setSelectedResetScope] = useState<string>("ALL");
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] =
    useState<RestoreBackupSummary | null>(null);
  const [resetResult, setResetResult] = useState<ResetDatabaseSummary | null>(
    null
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setRestoreResult(null);
    setResetResult(null);
    setConfirmingReset(false);
    const file = e.target.files?.[0];
    if (!file) {
      setPendingFileName(null);
      setPendingJsonText(null);
      return;
    }

    try {
      const text = await file.text();
      // Basic JSON syntax check before showing confirmation
      JSON.parse(text);
      setPendingFileName(file.name);
      setPendingJsonText(text);
    } catch {
      setPendingFileName(null);
      setPendingJsonText(null);
      setError("Selected file is not valid JSON.");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleCancelRestore = () => {
    setPendingFileName(null);
    setPendingJsonText(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingJsonText) return;
    setRestoring(true);
    setError(null);
    setRestoreResult(null);

    try {
      const res = await finappFetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: pendingJsonText,
      });

      const data = (await res.json()) as {
        restored?: RestoreBackupSummary;
        error?: string;
      };

      if (!res.ok || !data.restored) {
        throw new Error(data.error ?? `Restore failed (${res.status})`);
      }

      setRestoreResult(data.restored);
      setPendingFileName(null);
      setPendingJsonText(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      await refresh();
      if (onRestored) {
        await onRestored();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to restore JSON backup"
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleRequestReset = () => {
    setError(null);
    setRestoreResult(null);
    setResetResult(null);
    setPendingFileName(null);
    setPendingJsonText(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setSelectedResetScope("ALL");
    setConfirmingReset(true);
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    setError(null);
    setResetResult(null);

    try {
      const res = await finappFetch("/api/backup/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          selectedResetScope === "ALL" ? {} : { accountId: selectedResetScope }
        ),
      });

      const data = (await res.json()) as {
        reset?: ResetDatabaseSummary;
        error?: string;
      };

      if (!res.ok || !data.reset) {
        throw new Error(data.error ?? `Reset failed (${res.status})`);
      }

      setResetResult(data.reset);
      setConfirmingReset(false);

      await refresh();
      if (onRestored) {
        await onRestored();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete SQLite data"
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Database className="h-4 w-4 text-emerald-400" />
            <span>{messages.portfolio.backupSection}</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {messages.portfolio.backupDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={finappApiUrl("/api/backup/export")}
            download
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{messages.portfolio.exportBackupButton}</span>
          </a>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700">
            <Upload className="h-3.5 w-3.5" />
            <span>{messages.portfolio.restoreBackupButton}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={restoring || resetting}
            onClick={handleRequestReset}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{messages.portfolio.resetDatabaseButton}</span>
          </button>
        </div>
      </div>

      {confirmingReset && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200 space-y-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div className="flex-1 space-y-2">
              <p className="font-medium text-rose-100">
                {locale === "nl"
                  ? "Kies wat je wil wissen"
                  : "Choose what to reset"}
              </p>
              <select
                value={selectedResetScope}
                onChange={(e) => setSelectedResetScope(e.target.value)}
                disabled={resetting}
                className="w-full max-w-sm rounded-lg border border-rose-500/40 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-rose-400 focus:outline-none"
              >
                <option value="ALL">
                  {locale === "nl"
                    ? "Volledige database (alle brokers & data)"
                    : "Entire database (all brokers & data)"}
                </option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.broker})
                  </option>
                ))}
              </select>
              <p className="text-rose-200/80">
                {selectedResetScope === "ALL"
                  ? locale === "nl"
                    ? "Dit wist permanent alle belastingplichtigen, rekeningen, instrumenten, transacties, FX-cache, profielen en scenario's."
                    : "This will permanently wipe all Taxpayers, Accounts, Instruments, Transactions, FX cache entries, Tax Profiles, and Scenarios from your local SQLite database."
                  : locale === "nl"
                    ? "Dit verwijdert alle transacties en dividenden van de geselecteerde broker (inclusief ongebruikte instrumenten). Andere brokers blijven behouden."
                    : "This will permanently delete all transactions and dividends for the selected broker (plus any unused instruments). Other brokers stay untouched."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleConfirmReset()}
              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-rose-400 disabled:opacity-50"
            >
              {resetting
                ? locale === "nl"
                  ? "Bezig met wissen..."
                  : "Deleting..."
                : selectedResetScope === "ALL"
                  ? locale === "nl"
                    ? "Bevestig & wis alle data"
                    : "Confirm & Delete All Data"
                  : locale === "nl"
                    ? "Bevestig & wis geselecteerde broker"
                    : "Confirm & Reset Selected Broker"}
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => setConfirmingReset(false)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              {messages.settings.cancelButton}
            </button>
          </div>
        </div>
      )}

      {pendingFileName && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium text-amber-100">
                Ready to restore from <span className="font-mono">{pendingFileName}</span>
              </p>
              <p className="mt-1 text-amber-200/80">
                Restoring will replace all current Taxpayers, Accounts, Instruments,
                Transactions, FX cache entries, Tax Profiles, and Scenarios in your local
                SQLite database. Export a backup first if you want to keep your current data.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={restoring}
              onClick={() => void handleConfirmRestore()}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
            >
              {restoring ? "Restoring..." : "Confirm & Replace Local Data"}
            </button>
            <button
              type="button"
              disabled={restoring}
              onClick={handleCancelRestore}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              {messages.settings.cancelButton}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {restoreResult && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <div>
            <p className="font-medium text-emerald-100">
              Backup restored cleanly (schema v{restoreResult.schemaVersion}).
            </p>
            <p className="mt-1 text-emerald-200/80">
              Restored {restoreResult.counts.taxpayers} Taxpayer(s),{" "}
              {restoreResult.counts.accounts} Account(s),{" "}
              {restoreResult.counts.instruments} Instrument(s),{" "}
              {restoreResult.counts.transactions} Transaction(s), and{" "}
              {restoreResult.counts.scenarios} Scenario(s).
            </p>
          </div>
        </div>
      )}

      {resetResult && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <div>
            <p className="font-medium text-emerald-100">
              Local SQLite database cleared. Ready to start from scratch.
            </p>
            <p className="mt-1 text-emerald-200/80">
              Deleted {resetResult.counts.taxpayers} Taxpayer(s),{" "}
              {resetResult.counts.accounts} Account(s),{" "}
              {resetResult.counts.instruments} Instrument(s),{" "}
              {resetResult.counts.transactions} Transaction(s), and{" "}
              {resetResult.counts.scenarios} Scenario(s).
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
