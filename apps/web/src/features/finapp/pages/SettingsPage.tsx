"use client";

import { finappFetch, finappApiUrl } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import {
  Bell,
  Briefcase,
  Building2,
  Check,
  Database,
  Edit2,
  FileSpreadsheet,
  Landmark,
  Monitor,
  Moon,
  Palette,
  Plus,
  Sun,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { BackupRestorePanel } from "@/features/finapp/components/portfolio/BackupRestorePanel";
import { EnableBankingSection } from "@/features/finapp/components/banking/EnableBankingSection";
import { COLOR_THEMES } from "@product/contracts";
import {
  DEFAULT_BROKER_FEE_SCHEDULES,
  DEFAULT_BROKER_TAX_REGIME,
  type BrokerFeeSchedule,
  type BrokerType,
  type TaxRegime,
} from "@product/contracts";
import type { AccountRecord } from "@/features/finapp/lib/serviceTypes";
import { formatEur } from "@product/contracts";

interface AccountFormState {
  id: string | null;
  name: string;
  broker: BrokerType;
  defaultTaxRegime: TaxRegime;
  withholdsTob: boolean;
  cashBalanceEur: number;
  feeSchedule: BrokerFeeSchedule;
  ownerships: Array<{ taxpayerId: string; sharePercent: number }>;
  regimeHistory: Array<{ taxYear: number; taxRegime: TaxRegime }>;
}

const BROKER_OPTIONS: BrokerType[] = ["DEGIRO", "SAXO", "BOLERO", "MANUAL"];
const REGIME_OPTIONS: TaxRegime[] = ["OPT_IN", "OPT_OUT", "FOREIGN"];

export default function SettingsPage() {
  const {
    locale,
    setLocale,
    theme,
    resolvedTheme,
    setTheme,
    colorTheme,
    setColorTheme,
    hideAmounts,
    setHideAmounts,
    preferences,
    updatePreferences,
    messages,
    taxpayers,
    accounts,
    activeTaxpayer,
    activeTaxProfile,
    refresh,
  } = useApp();

  const isNl = locale === "nl";
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  // Taxpayer state
  const [newTaxpayerName, setNewTaxpayerName] = useState("");
  const [editingTaxpayerId, setEditingTaxpayerId] = useState<string | null>(
    null
  );
  const [editingTaxpayerName, setEditingTaxpayerName] = useState("");

  // Tax Profile state
  const [startYear, setStartYear] = useState(2026);
  const [baseExemptionEur, setBaseExemptionEur] = useState(10000);
  const [indexationRatePct, setIndexationRatePct] = useState(0);
  const [initialCarryForwardEur, setInitialCarryForwardEur] = useState(0);

  // Account modal/form state
  const [accountForm, setAccountForm] = useState<AccountFormState | null>(null);

  useEffect(() => {
    if (activeTaxProfile) {
      setStartYear(activeTaxProfile.startYear);
      setBaseExemptionEur(activeTaxProfile.baseExemptionEur);
      setIndexationRatePct(
        Number((activeTaxProfile.indexationRate * 100).toFixed(4))
      );
      setInitialCarryForwardEur(activeTaxProfile.initialCarryForwardEur);
    }
  }, [activeTaxProfile]);

  const showMessage = (success: string | null, err: string | null = null) => {
    setStatusSuccess(success);
    setStatusError(err);
  };

  function openNewAccountForm(presetBroker: BrokerType = "DEGIRO") {
    const defaultOwner = activeTaxpayer?.id ?? taxpayers[0]?.id ?? "";
    const defaultName =
      presetBroker === "SAXO"
        ? "Saxo Bank"
        : presetBroker === "BOLERO"
          ? "Bolero"
          : presetBroker === "DEGIRO"
            ? "DEGIRO"
            : "";

    setAccountForm({
      id: null,
      name: defaultName,
      broker: presetBroker,
      defaultTaxRegime: DEFAULT_BROKER_TAX_REGIME[presetBroker],
      withholdsTob:
        presetBroker === "DEGIRO" ||
        presetBroker === "SAXO" ||
        presetBroker === "BOLERO",
      cashBalanceEur: 0,
      feeSchedule: { ...DEFAULT_BROKER_FEE_SCHEDULES[presetBroker] },
      ownerships: defaultOwner
        ? [{ taxpayerId: defaultOwner, sharePercent: 100 }]
        : [],
      regimeHistory: [],
    });
  }

  function openEditAccountForm(account: AccountRecord) {
    setAccountForm({
      id: account.id,
      name: account.name,
      broker: account.broker,
      defaultTaxRegime: account.defaultTaxRegime,
      withholdsTob: account.withholdsTob,
      cashBalanceEur: account.cashBalanceEur ?? 0,
      feeSchedule: { ...account.feeSchedule },
      ownerships: account.ownerships.map((o) => ({
        taxpayerId: o.taxpayerId,
        sharePercent: Number((o.ownershipShare * 100).toFixed(2)),
      })),
      regimeHistory: account.regimeHistory.map((r) => ({
        taxYear: r.taxYear,
        taxRegime: r.taxRegime,
      })),
    });
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!accountForm || !accountForm.name.trim()) return;
    showMessage(null, null);

    const payload = {
      name: accountForm.name.trim(),
      broker: accountForm.broker,
      defaultTaxRegime: accountForm.defaultTaxRegime,
      withholdsTob: accountForm.withholdsTob,
      cashBalanceEur: accountForm.cashBalanceEur,
      feeSchedule: accountForm.feeSchedule,
      ownerships: accountForm.ownerships.map((o) => ({
        taxpayerId: o.taxpayerId,
        ownershipShare: o.sharePercent / 100,
      })),
      regimeHistory: accountForm.regimeHistory,
    };

    const url = accountForm.id
      ? `/api/accounts/${accountForm.id}`
      : "/api/accounts";
    const method = accountForm.id ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showMessage(null, data.error ?? "Failed to save account");
      return;
    }

    setAccountForm(null);
    await refresh();
    showMessage(messages.settings.savedConfirmation);
  }

  async function handleQuickUpdateAccount(
    account: AccountRecord,
    patch: {
      defaultTaxRegime?: TaxRegime;
      withholdsTob?: boolean;
      commissionFixedEur?: number;
    }
  ) {
    showMessage(null, null);
    const res = await finappFetch(`/api/accounts/${account.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        defaultTaxRegime: patch.defaultTaxRegime ?? account.defaultTaxRegime,
        withholdsTob:
          patch.withholdsTob !== undefined
            ? patch.withholdsTob
            : account.withholdsTob,
        feeSchedule:
          patch.commissionFixedEur !== undefined
            ? {
                ...account.feeSchedule,
                commissionFixedEur: patch.commissionFixedEur,
              }
            : account.feeSchedule,
      }),
    });
    if (res.ok) {
      await refresh();
      showMessage(messages.settings.savedConfirmation);
    }
  }

  async function handleDeleteAccount(id: string) {
    showMessage(null, null);
    const res = await finappFetch(`/api/accounts/${id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showMessage(null, data.error ?? "Failed to delete account");
      return;
    }
    await refresh();
    showMessage(messages.settings.savedConfirmation);
  }

  async function handleAddTaxpayer(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaxpayerName.trim()) return;
    showMessage(null, null);
    const res = await finappFetch("/api/taxpayers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newTaxpayerName.trim() }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showMessage(null, data.error ?? "Failed to add Taxpayer");
      return;
    }
    setNewTaxpayerName("");
    await refresh();
    showMessage(messages.settings.savedConfirmation);
  }

  async function handleRenameTaxpayer(id: string) {
    if (!editingTaxpayerName.trim()) return;
    showMessage(null, null);
    const res = await finappFetch(`/api/taxpayers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editingTaxpayerName.trim() }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showMessage(null, data.error ?? "Failed to update Taxpayer");
      return;
    }
    setEditingTaxpayerId(null);
    await refresh();
    showMessage(messages.settings.savedConfirmation);
  }

  async function handleDeleteTaxpayer(id: string) {
    showMessage(null, null);
    const res = await finappFetch(`/api/taxpayers/${id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showMessage(null, data.error ?? "Failed to delete Taxpayer");
      return;
    }
    await refresh();
    showMessage(messages.settings.savedConfirmation);
  }

  async function handleSaveTaxProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTaxpayer) return;
    showMessage(null, null);
    const res = await finappFetch(`/api/tax-profiles/${activeTaxpayer.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        startYear: Number(startYear),
        baseExemptionEur: Number(baseExemptionEur),
        indexationRate: Number(indexationRatePct) / 100,
        initialCarryForwardEur: Number(initialCarryForwardEur),
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showMessage(null, data.error ?? "Failed to update Tax Profile");
      return;
    }
    await refresh();
    showMessage(messages.settings.savedConfirmation);
  }

  const navAnchors = [
    { id: "rekeningen", label: isNl ? "Portefeuilles & Rekeningen" : "Accounts & Portfolios", icon: Briefcase },
    { id: "banking", label: "Enable Banking (PSD2)", icon: Building2 },
    { id: "weergave", label: isNl ? "Weergave" : "Appearance", icon: Palette },
    { id: "belastingen", label: isNl ? "Belastingen" : "Tax Profile", icon: Landmark },
    { id: "meldingen", label: isNl ? "Meldingen" : "Notifications", icon: Bell },
    { id: "belastingplichtigen", label: isNl ? "Belastingplichtigen" : "Taxpayers", icon: Users },
    { id: "gegevens", label: isNl ? "Gegevens & privacy" : "Data & Privacy", icon: Database },
  ];

  const cardClass = "app-card p-6 shadow-xs";
  const inputClass =
    "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-100";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {messages.settings.heading}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {messages.settings.subheading}
        </p>
      </div>

      {statusError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200">
          {statusError}
        </div>
      )}
      {statusSuccess && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">
          {statusSuccess}
        </div>
      )}

      {/* Kapitas-style 2-column Settings layout */}
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Left Sticky Section Nav */}
        <nav className="hidden w-52 shrink-0 space-y-1 lg:sticky lg:top-20 lg:block">
          {navAnchors.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-100"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Right Stacked Cards */}
        <div className="min-w-0 flex-1 max-w-3xl space-y-8">
          {/* 1. PORTEFEUILLES & REKENINGEN */}
          <section id="rekeningen" className="scroll-mt-20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "PORTEFEUILLES & REKENINGEN" : "ACCOUNTS & PORTFOLIOS"}
            </div>
            <div className={cardClass}>
              {accounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {isNl
                      ? "Nog geen brokerrekening aangemaakt"
                      : "No broker account created yet"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {isNl
                      ? "Kies je broker hieronder om in één klik een rekening aan te maken."
                      : "Choose your broker below to create an account in one click."}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {(["DEGIRO", "SAXO", "BOLERO", "MANUAL"] as const).map(
                      (b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => openNewAccountForm(b)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-[#111211]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{messages.settings.brokers[b]}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {accounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-600 dark:text-[var(--app-accent-text)]">
                            <Wallet className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              {acc.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {messages.settings.brokers[acc.broker]} ·{" "}
                              {acc.ownerships
                                .map((o) => {
                                  const tp = taxpayers.find(
                                    (t) => t.id === o.taxpayerId
                                  );
                                  return `${tp?.name ?? "Taxpayer"} ${Math.round(o.ownershipShare * 100)}%`;
                                })
                                .join(" · ")}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditAccountForm(acc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>{messages.settings.editButton}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAccount(acc.id)}
                            className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                            title={messages.settings.deleteButton}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Kapitas-style inline fields */}
                      <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] text-slate-500">
                            {isNl ? "Soort rekening" : "Account tax regime"}
                          </label>
                          <select
                            value={acc.defaultTaxRegime}
                            onChange={(e) =>
                              void handleQuickUpdateAccount(acc, {
                                defaultTaxRegime: e.target.value as TaxRegime,
                              })
                            }
                            className={`mt-1 w-full ${inputClass}`}
                          >
                            {REGIME_OPTIONS.map((r) => (
                              <option key={r} value={r}>
                                {messages.settings.regimes[r]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] text-slate-500">
                            {isNl
                              ? "Standaard transactiekosten (€)"
                              : "Default broker fee (€)"}
                          </label>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {formatEur(acc.feeSchedule.commissionFixedEur)}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              + {(acc.feeSchedule.fxFeePercent * 100).toFixed(2)}% FX
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500">
                            Cash:{" "}
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                              {formatEur(acc.cashBalanceEur ?? 0)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            {isNl ? "Houdt TOB in" : "Withholds TOB"}
                          </span>
                          <input
                            type="checkbox"
                            checked={acc.withholdsTob}
                            onChange={(e) =>
                              void handleQuickUpdateAccount(acc, {
                                withholdsTob: e.target.checked,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* + Nieuwe rekening button */}
              {!accountForm && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => openNewAccountForm("DEGIRO")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {isNl ? "Nieuwe rekening" : "New account"}
                    </span>
                  </button>
                </div>
              )}

              {/* Account Create/Edit Form */}
              {accountForm && (
                <form
                  onSubmit={(e) => void handleSaveAccount(e)}
                  className="mt-5 space-y-4 rounded-xl border border-blue-500/30 bg-blue-50/40 p-4 dark:bg-[var(--app-surface-alt)]"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {accountForm.id
                      ? isNl
                        ? "Rekening bewerken"
                        : "Edit account"
                      : isNl
                        ? "Nieuwe brokerrekening aanmaken"
                        : "Create new broker account"}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        {isNl ? "Naam rekening" : "Account name"}
                      </label>
                      <input
                        type="text"
                        required
                        value={accountForm.name}
                        onChange={(e) =>
                          setAccountForm({
                            ...accountForm,
                            name: e.target.value,
                          })
                        }
                        placeholder="bv. DEGIRO / Saxo Bank"
                        className={`mt-1 w-full ${inputClass}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500">
                        Broker
                      </label>
                      <select
                        value={accountForm.broker}
                        onChange={(e) => {
                          const broker = e.target.value as BrokerType;
                          setAccountForm({
                            ...accountForm,
                            broker,
                            defaultTaxRegime: DEFAULT_BROKER_TAX_REGIME[broker],
                            withholdsTob:
                              broker === "DEGIRO" ||
                              broker === "SAXO" ||
                              broker === "BOLERO",
                            feeSchedule: {
                              ...DEFAULT_BROKER_FEE_SCHEDULES[broker],
                            },
                          });
                        }}
                        className={`mt-1 w-full ${inputClass}`}
                      >
                        {BROKER_OPTIONS.map((b) => (
                          <option key={b} value={b}>
                            {messages.settings.brokers[b]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500">
                        {isNl ? "Soort rekening (Fiscaal regime)" : "Tax regime"}
                      </label>
                      <select
                        value={accountForm.defaultTaxRegime}
                        onChange={(e) =>
                          setAccountForm({
                            ...accountForm,
                            defaultTaxRegime: e.target.value as TaxRegime,
                          })
                        }
                        className={`mt-1 w-full ${inputClass}`}
                      >
                        {REGIME_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {messages.settings.regimes[r]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500">
                        {isNl
                          ? "Standaard transactiekosten (€)"
                          : "Default fixed fee (€)"}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={accountForm.feeSchedule.commissionFixedEur}
                        onChange={(e) =>
                          setAccountForm({
                            ...accountForm,
                            feeSchedule: {
                              ...accountForm.feeSchedule,
                              commissionFixedEur: Number(e.target.value) || 0,
                            },
                          })
                        }
                        className={`mt-1 w-full ${inputClass}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500">
                        {isNl ? "Cash saldo (€)" : "Cash balance (€)"}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={accountForm.cashBalanceEur}
                        onChange={(e) =>
                          setAccountForm({
                            ...accountForm,
                            cashBalanceEur: Number(e.target.value) || 0,
                          })
                        }
                        className={`mt-1 w-full ${inputClass}`}
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={accountForm.withholdsTob}
                      onChange={(e) =>
                        setAccountForm({
                          ...accountForm,
                          withholdsTob: e.target.checked,
                        })
                      }
                    />
                    <span>
                      {isNl
                        ? "Broker houdt Belgische beurstaks (TOB) automatisch in"
                        : "Broker automatically withholds Belgian TOB"}
                    </span>
                  </label>

                  {/* Ownership shares when multiple taxpayers exist */}
                  {taxpayers.length > 1 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
                      <div className="text-[11px] font-semibold text-slate-500">
                        {isNl ? "Op wiens naam? (Eigendomsaandeel)" : "Ownership Shares"}
                      </div>
                      {accountForm.ownerships.map((o, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <select
                            value={o.taxpayerId}
                            onChange={(e) => {
                              const next = [...accountForm.ownerships];
                              next[idx] = { ...o, taxpayerId: e.target.value };
                              setAccountForm({ ...accountForm, ownerships: next });
                            }}
                            className={inputClass}
                          >
                            {taxpayers.map((tp) => (
                              <option key={tp.id} value={tp.id}>
                                {tp.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={o.sharePercent}
                            onChange={(e) => {
                              const next = [...accountForm.ownerships];
                              next[idx] = {
                                ...o,
                                sharePercent: Number(e.target.value) || 0,
                              };
                              setAccountForm({ ...accountForm, ownerships: next });
                            }}
                            className={`w-20 ${inputClass}`}
                          />
                          <span className="text-xs text-slate-500">%</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAccountForm(null)}
                      className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:border-[var(--app-border)] dark:text-slate-300"
                    >
                      {messages.settings.cancelButton}
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211]"
                    >
                      {messages.settings.saveButton}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          {/* 2. WEERGAVE */}
          <section id="weergave" className="scroll-mt-20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "WEERGAVE" : "APPEARANCE"}
            </div>
            <div className={`${cardClass} space-y-6`}>
              {/* Color theme · 20 themes */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                      {isNl ? "Kleurthema · 20 thema's" : "Color theme · 20 themes"}
                    </div>
                    <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                      {isNl
                        ? "Elk thema bevat een zorgvuldig gekozen Donker en Licht palet."
                        : "Every theme includes curated Dark and Light palettes."}
                    </div>
                  </div>

                  {/* Light / Dark / System Segmented Control */}
                  <div
                    role="radiogroup"
                    aria-label={messages.shell.themeLabel}
                    className="inline-flex items-center rounded-full border p-0.5 text-xs"
                    style={{
                      backgroundColor: "var(--app-surface-alt)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    {(
                      [
                        { id: "light", icon: Sun, label: messages.shell.themeLight },
                        { id: "dark", icon: Moon, label: messages.shell.themeDark },
                        { id: "system", icon: Monitor, label: messages.shell.themeSystem },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const selected = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setTheme(opt.id)}
                          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition"
                          style={
                            selected
                              ? {
                                  backgroundColor: "var(--app-surface-elevated)",
                                  color: "var(--app-text)",
                                }
                              : { color: "var(--app-text-muted)" }
                          }
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 20-Theme Preview Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {COLOR_THEMES.map((t) => {
                    const p = t[resolvedTheme];
                    const isSelected = colorTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setColorTheme(t.id)}
                        className="group relative flex flex-col rounded-xl border p-2.5 text-left transition"
                        style={{
                          backgroundColor: p.surface,
                          borderColor: isSelected ? p.accent : p.border,
                          boxShadow: isSelected ? `0 0 0 1px ${p.accent}` : undefined,
                        }}
                      >
                        {/* Mini dashboard preview */}
                        <div
                          className="flex h-14 w-full gap-1.5 rounded-lg p-2"
                          style={{ backgroundColor: p.bg }}
                        >
                          {/* Mini sidebar */}
                          <div
                            className="flex w-7 flex-col gap-1 rounded p-1"
                            style={{ backgroundColor: p.surfaceAlt }}
                          >
                            <span
                              className="h-1 w-full rounded-full"
                              style={{ backgroundColor: p.accent }}
                            />
                            <span
                              className="h-1 w-3/4 rounded-full opacity-40"
                              style={{ backgroundColor: p.textMuted }}
                            />
                            <span
                              className="h-1 w-2/3 rounded-full opacity-40"
                              style={{ backgroundColor: p.textMuted }}
                            />
                          </div>
                          {/* Mini content */}
                          <div className="flex flex-1 flex-col justify-between">
                            <span
                              className="h-1.5 w-2/3 rounded-full"
                              style={{ backgroundColor: p.text }}
                            />
                            <div className="grid grid-cols-3 gap-1">
                              <span
                                className="h-4 rounded"
                                style={{ backgroundColor: p.chart1 }}
                              />
                              <span
                                className="h-4 rounded"
                                style={{ backgroundColor: p.chart2 }}
                              />
                              <span
                                className="h-4 rounded"
                                style={{ backgroundColor: p.chart3 }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex items-center justify-between px-0.5">
                          <span
                            className="truncate text-xs font-medium"
                            style={{ color: p.text }}
                          >
                            {t.name}
                          </span>
                          {isSelected && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: p.accent }}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="grid gap-4 border-t pt-5 sm:grid-cols-2"
                style={{ borderColor: "var(--app-border)" }}
              >
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {messages.shell.languageLabel}
                  </label>
                  <select
                    value={locale}
                    onChange={(e) => setLocale(e.target.value as "nl" | "en")}
                    className={`mt-1.5 w-full ${inputClass}`}
                  >
                    <option value="nl">Nederlands</option>
                    <option value="en">English</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {messages.shell.privacySettingLabel}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {messages.shell.privacySettingHint}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hideAmounts}
                    onClick={() => setHideAmounts(!hideAmounts)}
                    className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition"
                    style={{
                      backgroundColor: hideAmounts
                        ? "var(--app-accent)"
                        : "var(--app-surface-elevated)",
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        hideAmounts ? "translate-x-4" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 3. BELASTINGEN (Tax Profile) */}
          <section id="belastingen" className="scroll-mt-20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "BELASTINGEN" : "TAX PROFILE"}
            </div>
            <form
              onSubmit={(e) => void handleSaveTaxProfile(e)}
              className={`${cardClass} space-y-4`}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {messages.settings.startYearLabel}
                  </label>
                  <input
                    type="number"
                    min={2026}
                    value={startYear}
                    onChange={(e) => setStartYear(Number(e.target.value))}
                    className={`mt-1 w-full ${inputClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {messages.settings.baseExemptionLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={baseExemptionEur}
                    onChange={(e) => setBaseExemptionEur(Number(e.target.value))}
                    className={`mt-1 w-full ${inputClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {messages.settings.indexationRateLabel}
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    value={indexationRatePct}
                    onChange={(e) =>
                      setIndexationRatePct(Number(e.target.value))
                    }
                    className={`mt-1 w-full ${inputClass}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {messages.settings.initialCarryForwardLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step={100}
                    value={initialCarryForwardEur}
                    onChange={(e) =>
                      setInitialCarryForwardEur(Number(e.target.value))
                    }
                    className={`mt-1 w-full ${inputClass}`}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211]"
              >
                {messages.settings.saveButton}
              </button>
            </form>
          </section>

          {/* 4. MELDINGEN */}
          <section id="meldingen" className="scroll-mt-20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "MELDINGEN" : "NOTIFICATIONS"}
            </div>
            <div className={`${cardClass} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isNl ? "Grote koersbeweging" : "Large price move alert"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isNl
                      ? "Drempelwaarde voor aandelen/ETF's (verdubbeld voor crypto)."
                      : "Threshold for stocks/ETFs (doubled for crypto)."}
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                  {([3, 5, 10] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() =>
                        void updatePreferences({
                          notifications: { priceMoveThresholdPct: pct },
                        })
                      }
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        preferences.notifications.priceMoveThresholdPct === pct
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs dark:border-[var(--app-border)]">
                <span className="text-slate-700 dark:text-slate-200">
                  {isNl ? "Koersbeweging meldingen inschakelen" : "Enable price move alerts"}
                </span>
                <input
                  type="checkbox"
                  checked={preferences.notifications.enablePriceAlerts}
                  onChange={(e) =>
                    void updatePreferences({
                      notifications: { enablePriceAlerts: e.target.checked },
                    })
                  }
                />
              </label>

              <label className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs dark:border-[var(--app-border)]">
                <span className="text-slate-700 dark:text-slate-200">
                  {isNl
                    ? "Herinnering om Ander vermogen bij te werken"
                    : "Other wealth refresh reminders"}
                </span>
                <input
                  type="checkbox"
                  checked={preferences.notifications.enableOtherWealthReminders}
                  onChange={(e) =>
                    void updatePreferences({
                      notifications: {
                        enableOtherWealthReminders: e.target.checked,
                      },
                    })
                  }
                />
              </label>
            </div>
          </section>

          {/* 5. BELASTINGPLICHTIGEN */}
          <section id="belastingplichtigen" className="scroll-mt-20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {messages.settings.taxpayersSection}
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
                          onChange={(e) =>
                            setEditingTaxpayerName(e.target.value)
                          }
                          className={`w-full max-w-xs ${inputClass}`}
                        />
                        <button
                          type="button"
                          onClick={() => void handleRenameTaxpayer(tp.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {messages.settings.saveButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTaxpayerId(null)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-[var(--app-border)]"
                        >
                          {messages.settings.cancelButton}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {tp.name}
                        </span>
                        {tp.isDefault && (
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-300">
                            {messages.settings.defaultBadge}
                          </span>
                        )}
                      </div>
                    )}

                    {editingTaxpayerId !== tp.id && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTaxpayerId(tp.id);
                            setEditingTaxpayerName(tp.name);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
                        >
                          <Edit2 className="h-3 w-3" />
                          {messages.settings.editButton}
                        </button>
                        {taxpayers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteTaxpayer(tp.id)}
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
                onSubmit={(e) => void handleAddTaxpayer(e)}
                className="mt-4 flex gap-2"
              >
                <input
                  type="text"
                  value={newTaxpayerName}
                  onChange={(e) => setNewTaxpayerName(e.target.value)}
                  placeholder={messages.settings.addTaxpayerPlaceholder}
                  className={`w-full max-w-xs ${inputClass}`}
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{messages.settings.addTaxpayerButton}</span>
                </button>
              </form>
            </div>
          </section>

          {/* 6. GEGEVENS & PRIVACY */}
          <section id="gegevens" className="scroll-mt-20 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "GEGEVENS & PRIVACY" : "DATA & PRIVACY"}
            </div>
            <div className={`${cardClass} space-y-5`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {isNl ? "Excel (.xlsx) back-up" : "Excel (.xlsx) backup"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isNl
                      ? "Download je rekeningen, effecten, transacties, dividenden, ander vermogen en volglijst."
                      : "Download your accounts, instruments, transactions, dividends, other wealth, and watchlist."}
                  </div>
                </div>
                <a
                  href={finappApiUrl("/api/backup/excel")}
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>{isNl ? "Download Excel" : "Download Excel"}</span>
                </a>
              </div>

              <div className="border-t border-slate-200 pt-4 dark:border-[var(--app-border)]">
                <BackupRestorePanel onRestored={refresh} />
              </div>
            </div>
          </section>

          {/* 7. ENABLE BANKING (PSD2) */}
          <EnableBankingSection cardClass={cardClass} />
        </div>
      </div>
    </div>
  );
}
