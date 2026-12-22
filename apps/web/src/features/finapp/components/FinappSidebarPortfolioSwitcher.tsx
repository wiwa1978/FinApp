"use client";

import React from "react";
import { Check, ChevronDown, Wallet } from "lucide-react";
import { useAppOptional } from "./AppProvider";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function FinappSidebarPortfolioSwitcher() {
  const app = useAppOptional();
  const { state } = useSidebar();
  const [open, setOpen] = React.useState(false);

  if (!app || state === "collapsed") {
    return null;
  }

  const {
    locale,
    taxpayers,
    accounts,
    activeTaxpayer,
    activeTaxpayerId,
    setActiveTaxpayerId,
    activeAccountId,
    setActiveAccountId,
    messages,
  } = app;

  const isNl = locale === "nl";
  const scopedAccounts = accounts.filter((acc) => {
    if (!activeTaxpayerId || acc.ownerships.length === 0) return true;
    return acc.ownerships.some((o) => o.taxpayerId === activeTaxpayerId);
  });

  const activeAccount = scopedAccounts.find((a) => a.id === activeAccountId) ?? null;
  const portfolioLabel = `${messages.shell.portfolioOf} ${activeTaxpayer?.name ?? "Demo"}`;
  const allAccountsLabel = isNl ? "Alle rekeningen" : "All accounts";
  const accountLabel = activeAccount ? activeAccount.name : allAccountsLabel;

  return (
    <div className="px-2 pt-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-muted/40 px-3 py-2 text-left transition hover:bg-muted/70"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-background text-primary shadow-2xs">
                <Wallet className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-foreground">
                  {portfolioLabel}
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {accountLabel}
                </div>
              </div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" side="bottom" className="w-64 p-1.5">
          {taxpayers.length > 1 && (
            <div className="mb-1.5 border-b border-border pb-1.5">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {isNl ? "Portefeuille" : "Portfolio"}
              </div>
              {taxpayers.map((tp) => {
                const selected = tp.id === activeTaxpayerId;
                return (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => {
                      setActiveTaxpayerId(tp.id);
                      setActiveAccountId(null);
                      setOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs transition hover:bg-muted"
                  >
                    <span className={selected ? "font-semibold" : ""}>
                      {messages.shell.portfolioOf} {tp.name}
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {isNl ? "Rekening" : "Account"}
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveAccountId(null);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs transition hover:bg-muted"
            >
              <span className={activeAccountId === null ? "font-semibold" : ""}>
                {allAccountsLabel}
              </span>
              {activeAccountId === null && <Check className="h-3.5 w-3.5 text-primary" />}
            </button>
            {scopedAccounts.map((acc) => {
              const selected = acc.id === activeAccountId;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    setActiveAccountId(acc.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs transition hover:bg-muted"
                >
                  <span className={`truncate ${selected ? "font-semibold" : ""}`}>
                    {acc.name}
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
