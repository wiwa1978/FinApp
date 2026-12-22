"use client";

import React from "react";
import { FileSpreadsheet } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { finappApiUrl } from "@/features/finapp/lib/api";
import { BackupRestorePanel } from "@/features/finapp/components/portfolio/BackupRestorePanel";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function FinappBackupCard() {
  const { locale, refresh } = useApp();
  const isNl = locale === "nl";

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {isNl ? "Portefeuille-back-up & herstel" : "Portfolio backup & restore"}
        </CardTitle>
        <CardDescription>
          {isNl
            ? "Exporteer je rekeningen, effecten, transacties, dividenden, ander vermogen en volglijst naar Excel of JSON, of herstel een eerdere back-up."
            : "Export your accounts, instruments, transactions, dividends, other wealth, and watchlist to Excel or JSON, or restore a previous backup."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium">
              {isNl ? "Excel (.xlsx) back-up" : "Excel (.xlsx) backup"}
            </div>
            <div className="text-xs text-muted-foreground">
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

        <div className="border-t pt-4">
          <BackupRestorePanel onRestored={refresh} />
        </div>
      </CardContent>
    </Card>
  );
}
