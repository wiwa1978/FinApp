"use client";

import React, { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  Briefcase,
  Building2,
  Calculator,
  ChevronDown,
  CreditCard,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  PieChart,
  Plus,
  Search,
} from "lucide-react";
import { useAppOptional } from "./AppProvider";
import { GlobalSearchModal } from "./GlobalSearchModal";
import { SaleSimulatorModal } from "./simulator/SaleSimulatorModal";

export function FinappTopbarControls() {
  const app = useAppOptional();
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        addMenuRef.current &&
        !addMenuRef.current.contains(e.target as Node)
      ) {
        setAddMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!app) {
    return null;
  }

  const {
    locale,
    setLocale,
    hideAmounts,
    setHideAmounts,
    messages,
    activeTaxpayerId,
    selectedTaxYear,
  } = app;

  const pdfHref = `/api/finapp/tax-return/pdf?taxYear=${selectedTaxYear}${
    activeTaxpayerId
      ? `&taxpayerId=${encodeURIComponent(activeTaxpayerId)}`
      : ""
  }`;

  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 justify-center">
          {/* Search Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="relative hidden w-full max-w-xs items-center rounded-full border py-1.5 pl-9 pr-14 text-left text-xs transition sm:flex lg:max-w-sm"
            style={{
              backgroundColor: "var(--app-surface-alt)",
              borderColor: "var(--app-border)",
              color: "var(--app-text-muted)",
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
            <span className="truncate">{messages.shell.searchPlaceholder}</span>
            <kbd
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full border px-2 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
                color: "var(--app-text-muted)",
              }}
            >
              ⌘K
            </kbd>
          </button>

          {/* Mobile Search Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={messages.shell.searchPlaceholder}
            title={messages.shell.searchPlaceholder}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 sm:hidden dark:text-slate-400 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>

        {/* Right Controls: Language, Privacy Eye, + Add */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* NL / EN Language Switcher */}
          <div
            role="group"
            aria-label={messages.shell.languageLabel}
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]"
          >
            <button
              type="button"
              onClick={() => setLocale("nl")}
              className={`rounded-md px-1.5 py-1 transition sm:px-2 ${
                locale === "nl"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              NL
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-md px-1.5 py-1 transition sm:px-2 ${
                locale === "en"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              EN
            </button>
          </div>

          {/* Privacy Toggle */}
          <button
            type="button"
            onClick={() => setHideAmounts(!hideAmounts)}
            title={messages.shell.privacyToggleLabel}
            aria-label={messages.shell.privacyToggleLabel}
            aria-pressed={hideAmounts}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              hideAmounts
                ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
            }`}
          >
            {hideAmounts ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>

          {/* Primary + Toevoegen / + Add Dropdown */}
          <div className="relative" ref={addMenuRef}>
            <button
              type="button"
              onClick={() => setAddMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold shadow-sm transition hover:opacity-90 sm:gap-1.5 sm:px-3.5"
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#0b110d",
              }}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden min-[380px]:inline">{messages.shell.addButton}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
            </button>

            {addMenuOpen && (
              <div className="absolute right-0 z-40 mt-2 w-[26rem] max-w-[92vw] rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Investments Section */}
                  <div className="space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {locale === "nl" ? "Beleggen" : "Investments"}
                    </div>
                    <Link
                      href="/extensions/beleggingen"
                      onClick={() => setAddMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <Briefcase className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      <span>{messages.shell.addManual}</span>
                    </Link>
                    <Link
                      href="/extensions/import"
                      onClick={() => setAddMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-blue-600 dark:text-[var(--app-accent-text)]" />
                      <span>{messages.shell.addImportTransactions}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setAddMenuOpen(false);
                        setSimulatorOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <Calculator className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{messages.shell.addSimulateSale}</span>
                    </button>
                    <a
                      href={pdfHref}
                      download
                      onClick={() => setAddMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <FileDown className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{messages.shell.addExportPdf}</span>
                    </a>
                  </div>

                  {/* Banking Section */}
                  <div className="space-y-0.5 border-t border-slate-200 pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0 dark:border-[var(--app-border)]">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {locale === "nl" ? "Banken" : "Banking"}
                    </div>
                    <Link
                      href="/extensions/settings#banking"
                      onClick={() => setAddMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <Building2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{locale === "nl" ? "Bank koppelen" : "Connect bank"}</span>
                    </Link>
                    <Link
                      href="/extensions/bank/transactions"
                      onClick={() => setAddMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <CreditCard className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      <span>
                        {locale === "nl"
                          ? "Banktransacties"
                          : "Bank transactions"}
                      </span>
                    </Link>
                    <Link
                      href="/extensions/bank/budget"
                      onClick={() => setAddMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <PieChart className="h-4 w-4 shrink-0 text-blue-600 dark:text-[var(--app-accent-text)]" />
                      <span>
                        {locale === "nl" ? "Budgetten beheren" : "Manage budgets"}
                      </span>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      <SaleSimulatorModal
        open={simulatorOpen}
        onClose={() => setSimulatorOpen(false)}
      />
    </>
  );
}
