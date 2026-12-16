"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Upload,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  DetectedBroker,
  GenericColumnMapping,
  InstrumentPreviewDefault,
  ParseResult,
} from "@product/core";
import {
  DEFAULT_BROKER_FEE_SCHEDULES,
  DEFAULT_BROKER_TAX_REGIME,
  type AssetType,
  type BrokerType,
} from "@product/contracts";
import type {
  ImportPreviewModel,
  ImportPreviewPositionRow,
} from "@/features/finapp/lib/serviceTypes";

type ImportPreviewResponse = ParseResult & {
  previewModels: {
    merged: ImportPreviewModel;
    unmerged: ImportPreviewModel;
  };
};
import { GenericColumnMapper } from "./GenericColumnMapper";

interface CommitSummary {
  importedCount: number;
  skippedCount: number;
  instrumentsCreatedCount: number;
}

interface BrokerChoice {
  id: string;
  label: string;
  mappedBroker?: DetectedBroker;
  tipNl: string;
  tipEn: string;
}

const BROKER_CHOICES: BrokerChoice[] = [
  {
    id: "degiro",
    label: "DEGIRO",
    mappedBroker: "DEGIRO",
    tipNl: "Ga in DEGIRO naar Activiteit → Transacties → Exporteren (CSV).",
    tipEn: "In DEGIRO go to Activity → Transactions → Export (CSV).",
  },
  {
    id: "bolero",
    label: "Bolero",
    mappedBroker: "BOLERO",
    tipNl: "Ga in Bolero naar Portefeuille → Transactiehistoriek → Exporteren (Excel of CSV).",
    tipEn: "In Bolero go to Portfolio → Transaction History → Export (Excel or CSV).",
  },
  {
    id: "belfius",
    label: "Belfius",
    tipNl: "Download je transactieoverzicht als CSV of Excel in Belfius Direct Net.",
    tipEn: "Download your transaction overview as CSV or Excel in Belfius Direct Net.",
  },
  {
    id: "keytrade",
    label: "Keytrade Bank",
    tipNl: "Ga naar Beleggen → Transacties → Exporteer als CSV.",
    tipEn: "Go to Investing → Transactions → Export as CSV.",
  },
  {
    id: "saxo",
    label: "Saxo",
    mappedBroker: "SAXO",
    tipNl: "Ga in SaxoInvestor naar Portefeuille → Transacties → Exporteren naar Excel (.xlsx) of CSV.",
    tipEn: "In SaxoInvestor go to Portfolio → Transactions → Export to Excel (.xlsx) or CSV.",
  },
  {
    id: "medirect",
    label: "MeDirect",
    tipNl: "Exporteer je transactiehistoriek als CSV of Excel via je MeDirect-overzicht.",
    tipEn: "Export your transaction history as CSV or Excel from your MeDirect overview.",
  },
  {
    id: "traderepublic",
    label: "Trade Republic",
    tipNl: "Download je transactieoverzicht als CSV uit Trade Republic of via je eigen overzicht.",
    tipEn: "Download your transaction export as CSV from Trade Republic.",
  },
  {
    id: "revolut",
    label: "Revolut",
    tipNl: "Ga naar Aandelen → Overzichten → Rekeningafschrift (CSV).",
    tipEn: "Go to Stocks → Statements → Account statement (CSV).",
  },
  {
    id: "trading212",
    label: "Trading 212",
    tipNl: "Ga naar Geschiedenis → Exporteren → kies alle transacties (CSV).",
    tipEn: "Go to History → Export → select all transactions (CSV).",
  },
  {
    id: "ibkr",
    label: "Interactive Brokers",
    tipNl: "Gebruik Performance & Reports → Flex Queries of Activity Statement (CSV).",
    tipEn: "Use Performance & Reports → Flex Queries or Activity Statement (CSV).",
  },
  {
    id: "bitvavo",
    label: "Bitvavo",
    tipNl: "Ga naar Transactiegeschiedenis → Exporteren (CSV).",
    tipEn: "Go to Transaction History → Export (CSV).",
  },
  {
    id: "own",
    label: "Eigen lijst",
    mappedBroker: "GENERIC",
    tipNl: "Sleep eender welke CSV met datum, ISIN, type, aantal en prijs; je kan kolommen handmatig koppelen.",
    tipEn: "Drop any CSV with date, ISIN, type, quantity, and price; you can map columns manually.",
  },
];

const BROKER_DISPLAY_NAMES: Record<DetectedBroker, string> = {
  DEGIRO: "DEGIRO",
  SAXO: "Saxo",
  BOLERO: "Bolero",
  GENERIC: "CSV",
};

function deriveShortSymbol(name: string, isin: string): string {
  const parenMatch = name.match(/\(([A-Z0-9.-]{2,12})(?::[a-z]+)?/i);
  if (parenMatch?.[1]) {
    return parenMatch[1].toUpperCase();
  }
  const clean = name.replace(/[^A-Za-z0-9 ]/g, "").trim();
  const firstWord = clean.split(/\s+/)[0] ?? "";
  if (firstWord.length >= 2 && firstWord.length <= 5) {
    return firstWord.toUpperCase();
  }
  return isin.slice(0, 6).toUpperCase();
}

function formatCostAmount(amountEur: number, locale: "nl" | "en"): string {
  if (amountEur <= 0.0001) {
    return "—";
  }
  const formatted = new Intl.NumberFormat(locale === "nl" ? "nl-BE" : "en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountEur);
  return `${formatted} €`;
}

function interpolate(
  template: string,
  values: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(values[key] ?? "")
  );
}

interface ImportPanelProps {
  onImported?: () => void;
  redirectOnSuccess?: boolean;
}

export function ImportPanel({
  onImported,
  redirectOnSuccess = false,
}: ImportPanelProps = {}) {
  const router = useRouter();
  const { accounts, taxpayers, activeTaxpayerId, refresh, messages, locale } = useApp();
  const t = messages.importFlow;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedBrokerId, setSelectedBrokerId] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [newAccountName, setNewAccountName] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [editableInstruments, setEditableInstruments] = useState<
    InstrumentPreviewDefault[]
  >([]);
  const [mergeBuysPerInstrument, setMergeBuysPerInstrument] = useState(false);
  const [includeSells, setIncludeSells] = useState(true);
  const [positions, setPositions] = useState<ImportPreviewPositionRow[]>([]);
  const [showColumnMapper, setShowColumnMapper] = useState(false);
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false);
  const [commitSummary, setCommitSummary] = useState<CommitSummary | null>(null);

  useEffect(() => {
    const firstAccount = accounts[0];
    if (!selectedAccountId && firstAccount) {
      setSelectedAccountId(firstAccount.id);
    }
  }, [accounts, selectedAccountId]);

  useEffect(() => {
    if (preview && accounts.length === 0 && !newAccountName) {
      const defaultName =
        preview.detectedBroker === "DEGIRO"
          ? "DEGIRO"
          : preview.detectedBroker === "SAXO"
            ? "Saxo Bank"
            : preview.detectedBroker === "BOLERO"
              ? "Bolero"
              : locale === "nl"
                ? "Mijn portefeuille"
                : "My Portfolio";
      setNewAccountName(defaultName);
    }
  }, [preview, accounts.length, newAccountName, locale]);

  const previewModel = useMemo(() => {
    if (!preview) return null;
    return mergeBuysPerInstrument
      ? preview.previewModels.merged
      : preview.previewModels.unmerged;
  }, [preview, mergeBuysPerInstrument]);

  useEffect(() => {
    if (previewModel) {
      setPositions(previewModel.positions);
    } else {
      setPositions([]);
    }
  }, [previewModel]);

  const selectedBrokerChoice = useMemo(
    () => BROKER_CHOICES.find((b) => b.id === selectedBrokerId) ?? null,
    [selectedBrokerId]
  );

  const requestPreview = useCallback(
    async (file: File, mapping?: GenericColumnMapping) => {
      setLoadingPreview(true);
      setError(null);
      setCommitSummary(null);
      try {
        const formData = new FormData();
        formData.append("file", file);
        if (mapping) {
          formData.append("mapping", JSON.stringify(mapping));
        }

        const res = await finappFetch("/api/import/preview", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? `Preview failed (${res.status})`);
        }

        const parsed = data as ImportPreviewResponse;
        setPreview(parsed);
        setEditableInstruments(parsed.instruments);
        setShowColumnMapper(parsed.needsManualMapping);

        if (parsed.detectedBroker !== "GENERIC") {
          const matchingAccount = accounts.find(
            (a) => a.broker === parsed.detectedBroker
          );
          if (matchingAccount) {
            setSelectedAccountId(matchingAccount.id);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to parse file");
        setPreview(null);
      } finally {
        setLoadingPreview(false);
      }
    },
    [accounts]
  );

  const handleFileSelected = useCallback(
    (file: File | null) => {
      if (!file) return;
      setSelectedFile(file);
      void requestPreview(file);
    },
    [requestPreview]
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFileSelected(file);
  };

  const handlePositionChange = (
    id: string,
    patch: Partial<ImportPreviewPositionRow>
  ) => {
    setPositions((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              ...patch,
              edited:
                patch.quantity !== undefined ||
                patch.displayUnitPrice !== undefined ||
                patch.date !== undefined
                  ? true
                  : row.edited,
            }
          : row
      )
    );
  };

  const commitCount = useMemo(() => {
    if (!previewModel) return 0;
    const selectedPositionsCount = positions.filter(
      (pos) => pos.selected && pos.quantity > 0
    ).length;
    return (
      selectedPositionsCount +
      (includeSells ? previewModel.sells.length : 0) +
      previewModel.otherTransactions.length
    );
  }, [positions, previewModel, includeSells]);

  const handleCommit = async (): Promise<void> => {
    if (!preview || !previewModel || commitCount === 0) {
      return;
    }

    setCommitting(true);
    setError(null);
    try {
      let targetAccountId = selectedAccountId;

      // Auto-create a broker Account if none exists yet so the user is never blocked
      if (!targetAccountId) {
        const ownerId = activeTaxpayerId ?? taxpayers[0]?.id;
        if (!ownerId) {
          throw new Error(
            locale === "nl"
              ? "Geen belastingplichtige gevonden. Vernieuw de pagina."
              : "No Taxpayer found. Please refresh the page."
          );
        }
        const broker: BrokerType =
          preview.detectedBroker === "DEGIRO" ||
          preview.detectedBroker === "SAXO" ||
          preview.detectedBroker === "BOLERO"
            ? preview.detectedBroker
            : "MANUAL";
        const accountName =
          newAccountName.trim() ||
          (broker === "SAXO"
            ? "Saxo Bank"
            : broker === "BOLERO"
              ? "Bolero"
              : broker === "DEGIRO"
                ? "DEGIRO"
                : "Portefeuille");

        const accRes = await finappFetch("/api/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: accountName,
            broker,
            defaultTaxRegime: DEFAULT_BROKER_TAX_REGIME[broker],
            withholdsTob:
              broker === "BOLERO" || broker === "SAXO" || broker === "DEGIRO",
            feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES[broker],
            ownerships: [{ taxpayerId: ownerId, ownershipShare: 1 }],
            regimeHistory: [],
          }),
        });
        const accData = (await accRes.json()) as {
          account?: { id: string };
          error?: string;
        };
        if (!accRes.ok || !accData.account?.id) {
          throw new Error(
            accData.error ?? "Failed to create broker account automatically"
          );
        }
        targetAccountId = accData.account.id;
        setSelectedAccountId(targetAccountId);
      }

      const res = await finappFetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: targetAccountId,
          previewCommit: {
            positions,
            sells: previewModel.sells,
            otherTransactions: previewModel.otherTransactions,
            includeSells,
            mergeBuysPerInstrument,
          },
          dividends: preview.dividends ?? [],
          instruments: editableInstruments,
          cashBalanceEur: preview.cashBalanceEur ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? `Import failed (${res.status})`);
      }

      setCommitSummary({
        importedCount: data.importedCount,
        skippedCount: data.skippedCount,
        instrumentsCreatedCount: data.instrumentsCreatedCount,
      });
      await refresh();
      onImported?.();

      if (redirectOnSuccess) {
        router.push("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to commit import");
    } finally {
      setCommitting(false);
    }
  };

  const handleReset = (): void => {
    setSelectedFile(null);
    setPreview(null);
    setPositions([]);
    setEditableInstruments([]);
    setShowColumnMapper(false);
    setError(null);
    setCommitSummary(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const assetLabel = (assetType: AssetType): string => {
    switch (assetType) {
      case "STOCK":
        return t.assetStock;
      case "ETF_DIST":
      case "ETF_ACC_NON_BE":
      case "ETF_ACC_BE":
        return t.assetEtf;
      case "BOND":
        return t.assetBond;
      case "FUND":
        return t.assetFund;
      case "CRYPTO":
        return t.assetCrypto;
      default:
        return t.assetOther;
    }
  };

  // Determine whether an ISIN appears in both Pre-2026 and 2026+ eras
  const multiEraIsins = useMemo(() => {
    const erasByIsin = new Map<string, Set<string>>();
    for (const p of positions) {
      const set = erasByIsin.get(p.isin) ?? new Set<string>();
      set.add(p.era);
      erasByIsin.set(p.isin, set);
    }
    return new Set(
      Array.from(erasByIsin.entries())
        .filter(([, set]) => set.size > 1)
        .map(([isin]) => isin)
    );
  }, [positions]);

  // === STATE 1: UPLOAD VIEW (Screenshot 2) ===
  if (!preview) {
    return (
      <section className="max-w-3xl rounded-2xl border border-slate-800/90 bg-[var(--app-surface)] p-6 shadow-lg">
        <h2 className="text-sm font-semibold text-slate-100">
          {t.brokerQuestion}
        </h2>

        {/* Broker Selector Pills */}
        <div className="mt-3.5 flex flex-wrap gap-2">
          {BROKER_CHOICES.map((broker) => {
            const isSelected = selectedBrokerId === broker.id;
            const label =
              broker.id === "own" ? t.ownListBroker : broker.label;
            return (
              <button
                key={broker.id}
                type="button"
                onClick={() => {
                  setSelectedBrokerId(isSelected ? null : broker.id);
                  if (broker.mappedBroker && broker.mappedBroker !== "GENERIC") {
                    const match = accounts.find(
                      (a) => a.broker === broker.mappedBroker
                    );
                    if (match) setSelectedAccountId(match.id);
                  }
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? "border-blue-500/70 bg-blue-500/15 text-blue-200"
                    : "border-slate-700/80 bg-[var(--app-surface-alt)] text-slate-300 hover:border-slate-600 hover:text-white"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          {t.brokerHelper}
        </p>

        {selectedBrokerChoice && (
          <div className="mt-3 rounded-xl border border-blue-500/30 bg-blue-950/25 px-4 py-2.5 text-xs text-blue-200">
            <span className="font-semibold">
              {interpolate(t.brokerTipTitle, {
                broker:
                  selectedBrokerChoice.id === "own"
                    ? t.ownListBroker
                    : selectedBrokerChoice.label,
              })}
              :{" "}
            </span>
            {locale === "nl"
              ? selectedBrokerChoice.tipNl
              : selectedBrokerChoice.tipEn}
          </div>
        )}

        {/* Dashed Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              fileInputRef.current?.click();
            }
          }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-14 text-center transition ${
            isDragging
              ? "border-blue-400 bg-blue-950/30"
              : "border-slate-700/90 bg-[var(--app-surface-alt)]/70 hover:border-slate-500"
          }`}
        >
          <Upload className="h-6 w-6 text-blue-400" />
          <p className="mt-3 text-sm font-semibold text-slate-100">
            {loadingPreview
              ? t.parsingFile
              : selectedFile
                ? selectedFile.name
                : t.dropzoneTitle}
          </p>
          <p className="mt-1 text-xs text-slate-400">{t.dropzoneSub}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
          />
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Info Bullets */}
        <ul className="mt-5 space-y-2 text-xs text-slate-400">
          <li className="flex items-start gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
            <span>{t.bullet1}</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
            <span>{t.bullet2}</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
            <div>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-slate-400" />
                <span>{t.bullet3}</span>
              </span>
              <div className="mt-0.5">
                <button
                  type="button"
                  onClick={() => setShowPrivacyInfo((prev) => !prev)}
                  className="text-blue-400 underline underline-offset-2 hover:text-blue-300"
                >
                  {t.privacyLink}
                </button>
              </div>
              {showPrivacyInfo && (
                <p className="mt-1.5 rounded-lg border border-slate-800 bg-[var(--app-surface-alt)] p-2.5 text-[11px] text-slate-300">
                  {t.privacyDetail}
                </p>
              )}
            </div>
          </li>
        </ul>

        <p className="mt-5 text-[11px] text-slate-500">{t.footnote}</p>
      </section>
    );
  }

  // === STATE 2: FILE READ / REVIEW VIEW (Screenshot 3) ===
  const brokerTitle = BROKER_DISPLAY_NAMES[preview.detectedBroker];
  const orphanNamesPreview = (previewModel?.orphanSells ?? [])
    .slice(0, 3)
    .map((o) => o.instrumentName)
    .join(", ");
  const hasMoreOrphans = (previewModel?.orphanSells.length ?? 0) > 3;

  return (
    <div className="space-y-5">
      {/* Top Summary & Options Card */}
      <section className="rounded-2xl border border-slate-800/90 bg-[var(--app-surface)] p-6 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            {selectedFile && (
              <div className="text-[11px] text-slate-500">
                {selectedFile.name}
              </div>
            )}
            <h2 className="mt-0.5 text-base font-semibold text-white">
              {brokerTitle} · {t.transactionOverviewSuffix}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {interpolate(t.statsPositions, {
                count: positions.length,
              })}
              {previewModel && previewModel.sellsCount > 0
                ? ` · ${interpolate(t.statsSells, { count: previewModel.sellsCount })}`
                : ""}
              {previewModel && previewModel.skippedRowsCount > 0
                ? ` · ${interpolate(t.statsSkipped, { count: previewModel.skippedRowsCount })}`
                : ""}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {accounts.length > 0 && (
              <select
                aria-label={t.targetAccountLabel}
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="rounded-lg border border-slate-700/80 bg-[var(--app-surface-alt)] px-3 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-700/80 bg-[var(--app-surface-alt)] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              {t.otherFileButton}
            </button>
          </div>
        </div>

        {/* Checkboxes */}
        <div className="mt-5 space-y-2.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={mergeBuysPerInstrument}
              onChange={(e) => setMergeBuysPerInstrument(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-blue-500"
            />
            <span>
              <span className="font-medium text-slate-100">
                {t.mergeBuysLabel}
              </span>{" "}
              <span className="text-slate-400">{t.mergeBuysHint}</span>
            </span>
          </label>

          {previewModel && previewModel.sellsCount > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={includeSells}
                onChange={(e) => setIncludeSells(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-blue-500"
              />
              <span>
                <span className="font-medium text-slate-100">
                  {interpolate(t.includeSellsLabel, {
                    count: previewModel.sellsCount,
                  })}
                </span>{" "}
                <span className="text-slate-400">{t.includeSellsHint}</span>
              </span>
            </label>
          )}
        </div>

        {/* Adjust Columns Link */}
        {preview.headers.length > 0 && (
          <div className="mt-3.5">
            <button
              type="button"
              onClick={() => setShowColumnMapper((prev) => !prev)}
              className="text-xs font-medium text-blue-400 transition hover:text-blue-300"
            >
              {t.adjustColumnsLink}
            </button>
          </div>
        )}

        {showColumnMapper && selectedFile && (
          <div className="mt-4">
            <GenericColumnMapper
              headers={preview.headers}
              sampleRows={preview.sampleRows}
              loading={loadingPreview}
              onApply={(mapping) => void requestPreview(selectedFile, mapping)}
            />
          </div>
        )}

        {/* Orphan Sells Amber Warning Callout */}
        {previewModel && previewModel.orphanSells.length > 0 && (
          <div className="mt-4 rounded-lg border-l-2 border-amber-400 bg-[var(--app-surface-alt)] px-4 py-3 text-xs leading-relaxed text-slate-300">
            {interpolate(t.orphanSellsWarning, {
              count: previewModel.orphanSells.length,
              names: hasMoreOrphans
                ? `${orphanNamesPreview}, …`
                : orphanNamesPreview,
            })}
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {commitSummary && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                {interpolate(t.commitSuccess, {
                  imported: commitSummary.importedCount,
                  skipped: commitSummary.skippedCount,
                  instruments: commitSummary.instrumentsCreatedCount,
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="rounded-md bg-emerald-500/20 px-3 py-1 font-medium text-emerald-200 transition hover:bg-emerald-500/30"
            >
              {t.goToOverview}
            </button>
          </div>
        )}
      </section>

      {/* Positions Table Card (Screenshot 3) */}
      {!preview.needsManualMapping && positions.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[var(--app-surface)] shadow-lg">
          <div className="border-b border-slate-800/80 px-6 py-4">
            <h3 className="text-sm font-semibold text-white">
              {t.positionsHeading}
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800/70 text-xs">
              <thead className="bg-[var(--app-surface-alt)] text-left text-[11px] font-medium text-slate-400">
                <tr>
                  <th className="w-10 py-3 pl-6 pr-2" aria-label="Select" />
                  <th className="px-3 py-3">{t.colInstrument}</th>
                  <th className="px-3 py-3 text-right">{t.colQuantity}</th>
                  <th className="px-3 py-3 text-right">{t.colBuyPrice}</th>
                  <th className="px-3 py-3">{t.colDate}</th>
                  <th className="py-3 pl-3 pr-6 text-right">{t.colCosts}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {positions.map((pos) => {
                  const symbol =
                    pos.ticker || deriveShortSymbol(pos.instrumentName, pos.isin);
                  return (
                    <tr
                      key={pos.id}
                      className={`transition ${
                        pos.selected
                          ? "hover:bg-slate-800/30"
                          : "opacity-45 hover:opacity-70"
                      }`}
                    >
                      <td className="py-3.5 pl-6 pr-2 align-middle">
                        <input
                          type="checkbox"
                          checked={pos.selected}
                          onChange={(e) =>
                            handlePositionChange(pos.id, {
                              selected: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-blue-500"
                        />
                      </td>
                      <td className="px-3 py-3.5 align-middle">
                        <div className="font-semibold text-slate-100">
                          {pos.instrumentName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded bg-[var(--app-surface-alt)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300 ring-1 ring-slate-800">
                            {symbol}
                          </span>
                          <span className="font-mono text-slate-500">
                            {pos.isin}
                          </span>
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {assetLabel(pos.assetType)}
                          </span>
                          {multiEraIsins.has(pos.isin) && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                pos.era === "PRE_2026"
                                  ? "bg-amber-500/15 text-amber-300"
                                  : "bg-blue-500/15 text-blue-300"
                              }`}
                            >
                              {pos.era === "PRE_2026"
                                ? t.pre2026Badge
                                : t.post2026Badge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right align-middle">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label={`${t.colQuantity} ${pos.instrumentName}`}
                          value={pos.quantity}
                          onChange={(e) => {
                            const val = Number.parseFloat(e.target.value);
                            if (Number.isFinite(val) && val >= 0) {
                              handlePositionChange(pos.id, { quantity: val });
                            }
                          }}
                          className="w-24 rounded-md border border-slate-700/80 bg-[var(--app-surface-alt)] px-2.5 py-1.5 text-right font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-3.5 text-right align-middle">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            aria-label={`${t.colBuyPrice} ${pos.instrumentName}`}
                            value={Number(pos.displayUnitPrice.toFixed(2))}
                            onChange={(e) => {
                              const val = Number.parseFloat(e.target.value);
                              if (Number.isFinite(val) && val >= 0) {
                                handlePositionChange(pos.id, {
                                  displayUnitPrice: val,
                                  unitPriceEur:
                                    pos.originalCurrency === "EUR"
                                      ? val
                                      : pos.fxRateToEur
                                        ? val * pos.fxRateToEur
                                        : val,
                                });
                              }
                            }}
                            className="w-24 rounded-md border border-slate-700/80 bg-[var(--app-surface-alt)] px-2.5 py-1.5 text-right font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                          />
                          <span className="w-7 text-left text-[11px] font-medium text-slate-400">
                            {pos.originalCurrency}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-middle">
                        <input
                          type="date"
                          aria-label={`${t.colDate} ${pos.instrumentName}`}
                          value={pos.date}
                          onChange={(e) =>
                            handlePositionChange(pos.id, {
                              date: e.target.value,
                            })
                          }
                          className="rounded-md border border-slate-700/80 bg-[var(--app-surface-alt)] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                        />
                      </td>
                      <td className="whitespace-nowrap py-3.5 pl-3 pr-6 text-right align-middle font-mono text-xs text-slate-400">
                        {formatCostAmount(pos.totalCostEur, locale)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Commit Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[var(--app-surface-alt)] px-6 py-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
              {accounts.length === 0 ? (
                <>
                  <label
                    htmlFor="import-auto-account"
                    className="text-slate-400"
                  >
                    {locale === "nl"
                      ? "Nieuwe rekening aanmaken:"
                      : "Create new account:"}
                  </label>
                  <input
                    id="import-auto-account"
                    type="text"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    placeholder="DEGIRO / Saxo Bank"
                    className="w-44 rounded-lg border border-slate-700 bg-[var(--app-surface-alt)] px-2.5 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                  <Link
                    href="/extensions/settings#rekeningen"
                    className="text-[11px] text-blue-400 hover:underline"
                  >
                    {locale === "nl"
                      ? "of beheer in Instellingen"
                      : "or manage in Settings"}
                  </Link>
                </>
              ) : (
                <>
                  <label
                    htmlFor="import-target-account"
                    className="text-slate-400"
                  >
                    {t.targetAccountLabel}:
                  </label>
                  <select
                    id="import-target-account"
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[var(--app-surface-alt)] px-2.5 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.broker})
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
            <button
              type="button"
              disabled={committing || commitCount === 0}
              onClick={() => void handleCommit()}
              className="rounded-lg bg-neutral-900 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 dark:bg-white dark:text-[#111211] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {committing
                ? t.committingButton
                : interpolate(t.commitButton, {
                    count: commitCount,
                  })}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
