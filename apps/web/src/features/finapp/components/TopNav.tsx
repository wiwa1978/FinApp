"use client";

import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Calculator,
  FileDown,
  LayoutDashboard,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { SaleSimulatorModal } from "./simulator/SaleSimulatorModal";

export function TopNav() {
  const pathname = usePathname();
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const {
    messages,
    taxpayers,
    activeTaxpayerId,
    setActiveTaxpayerId,
    selectedTaxYear,
  } = useApp();

  const navItems = [
    {
      href: "/",
      label: messages.nav.dashboard,
      icon: LayoutDashboard,
    },
    {
      href: "/simuleren",
      label: messages.nav.optimizer,
      icon: Sparkles,
    },
    {
      href: "/portfolio",
      label: messages.nav.portfolio,
      icon: Briefcase,
    },
  ];

  const pdfHref = activeTaxpayerId
    ? `/api/tax-return/pdf?taxpayerId=${encodeURIComponent(activeTaxpayerId)}&year=${selectedTaxYear}`
    : `/api/tax-return/pdf?year=${selectedTaxYear}`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-[100rem] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 2xl:max-w-[112rem]">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-sm font-bold text-emerald-400 ring-1 ring-emerald-500/30">
              €
            </span>
            <div>
              <div className="text-sm font-semibold tracking-tight text-slate-100">
                {messages.app.title}
              </div>
              <div className="text-[11px] text-slate-400">
                {messages.app.localOnlyBadge}
              </div>
            </div>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-slate-800 text-slate-50 ring-1 ring-slate-700"
                      : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {taxpayers.length > 1 && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5">
              <Users className="h-4 w-4 text-slate-400" />
              <label htmlFor="taxpayer-switcher" className="sr-only">
                {messages.nav.taxpayerLabel}
              </label>
              <select
                id="taxpayer-switcher"
                value={activeTaxpayerId ?? ""}
                onChange={(e) => setActiveTaxpayerId(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-100 focus:outline-none"
              >
                {taxpayers.map((tp) => (
                  <option
                    key={tp.id}
                    value={tp.id}
                    className="bg-slate-900 text-slate-100"
                  >
                    {tp.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSimulatorOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 hover:text-emerald-200"
          >
            <Calculator className="h-4 w-4" />
            <span>{messages.nav.simulateSale}</span>
          </button>

          <a
            href={pdfHref}
            download
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-slate-100"
            title={`${messages.nav.taxReturnPdf} (${selectedTaxYear})`}
          >
            <FileDown className="h-4 w-4 text-emerald-400" />
            <span>{messages.nav.taxReturnPdf}</span>
          </a>

          <Link
            href="/extensions/settings"
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              pathname.startsWith("/settings")
                ? "bg-slate-800 text-slate-50 ring-1 ring-slate-700"
                : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-slate-100"
            }`}
          >
            <Settings className="h-4 w-4" />
            <span>{messages.nav.settings}</span>
          </Link>
        </div>
      </div>
      <SaleSimulatorModal
        open={simulatorOpen}
        onClose={() => setSimulatorOpen(false)}
      />
    </header>
  );
}
