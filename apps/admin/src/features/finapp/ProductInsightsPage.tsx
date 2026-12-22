"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Briefcase,
  Building2,
  Eye,
  Landmark,
  LineChart,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { apiRequest } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AdminProductInsights {
  overview: {
    totalPortfolios: number;
    usersWithPortfolios: number;
    totalTaxpayers: number;
    totalInstruments: number;
    watchedUniqueIsins: number;
    watchlistItemsCount: number;
    tradedUniqueIsins: number;
    totalTransactions: number;
    totalDividends: number;
    totalScenarios: number;
    totalOtherWealth: number;
    totalBankConnections: number;
    totalBankAccounts: number;
    totalBankTransactions: number;
  };
  portfoliosByBroker: Array<{ broker: string; count: number }>;
  portfoliosByRegime: Array<{ taxRegime: string; count: number }>;
  instrumentsByType: Array<{ assetType: string; count: number }>;
  bankConnectionsByStatus: Array<{ status: string; count: number }>;
  topWatchedInstruments: Array<{
    isin: string;
    ticker: string | null;
    name: string;
    watchersCount: number;
  }>;
  topTradedInstruments: Array<{
    isin: string;
    ticker: string | null;
    name: string;
    assetType: string;
    transactionsCount: number;
    accountsCount: number;
  }>;
}

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: number;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value.toLocaleString()}</div>
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      </CardContent>
    </Card>
  );
}

function BreakdownCard({
  title,
  description,
  rows,
  emptyLabel,
}: {
  title: string;
  description: string;
  rows: Array<{ label: string; count: number }>;
  emptyLabel: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => {
              const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{row.label}</span>
                    <span className="text-muted-foreground">
                      {row.count.toLocaleString()} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ProductInsightsPage() {
  const [insights, setInsights] = useState<AdminProductInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInsights = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await apiRequest<AdminProductInsights>("/admin/finapp/insights");
      setInsights(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load product insights");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiRequest<AdminProductInsights>("/admin/finapp/insights")
      .then((data) => {
        if (!cancelled) {
          setInsights(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load product insights");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-64 bg-muted rounded" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="h-28 bg-muted rounded-xl" />
            <div className="h-28 bg-muted rounded-xl" />
            <div className="h-28 bg-muted rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !insights) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-4">
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error ?? "Failed to load product insights."}
        </div>
        <Button variant="outline" onClick={() => void loadInsights(false)}>
          Retry
        </Button>
      </div>
    );
  }

  const { overview } = insights;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Activity className="h-6 w-6 text-primary" />
            Product Insights
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live portfolio, instrument, watchlist, and banking activity across all users.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadInsights(true)}
          disabled={refreshing}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Primary KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          title="Portfolios"
          value={overview.totalPortfolios}
          subtitle={`${overview.usersWithPortfolios.toLocaleString()} users · ${overview.totalTaxpayers.toLocaleString()} taxpayers`}
          icon={Briefcase}
        />
        <KpiCard
          title="Instruments Monitored"
          value={overview.totalInstruments}
          subtitle={`${overview.tradedUniqueIsins.toLocaleString()} traded · ${overview.watchedUniqueIsins.toLocaleString()} watched`}
          icon={TrendingUp}
        />
        <KpiCard
          title="Watchlist Entries"
          value={overview.watchlistItemsCount}
          subtitle={`${overview.watchedUniqueIsins.toLocaleString()} unique ISINs watched`}
          icon={Eye}
        />
        <KpiCard
          title="Investment Transactions"
          value={overview.totalTransactions}
          subtitle={`${overview.totalDividends.toLocaleString()} dividend records`}
          icon={LineChart}
        />
        <KpiCard
          title="Bank Connections"
          value={overview.totalBankConnections}
          subtitle={`${overview.totalBankAccounts.toLocaleString()} accounts · ${overview.totalBankTransactions.toLocaleString()} txns`}
          icon={Landmark}
        />
        <KpiCard
          title="Tax Scenarios"
          value={overview.totalScenarios}
          subtitle={`${overview.totalOtherWealth.toLocaleString()} other wealth entries`}
          icon={Building2}
        />
      </div>

      {/* Breakdowns */}
      <div className="grid gap-4 md:grid-cols-2">
        <BreakdownCard
          title="Portfolios by Broker"
          description="Distribution of user brokerage accounts"
          rows={insights.portfoliosByBroker.map((r) => ({ label: r.broker, count: r.count }))}
          emptyLabel="No portfolios created yet."
        />
        <BreakdownCard
          title="Portfolios by Tax Regime"
          description="Default Belgian tax regime per portfolio"
          rows={insights.portfoliosByRegime.map((r) => ({ label: r.taxRegime, count: r.count }))}
          emptyLabel="No portfolios created yet."
        />
        <BreakdownCard
          title="Instruments by Asset Type"
          description="Tracked securities in the catalog"
          rows={insights.instrumentsByType.map((r) => ({ label: r.assetType, count: r.count }))}
          emptyLabel="No instruments tracked yet."
        />
        <BreakdownCard
          title="Bank Connections by Status"
          description="Health of Open Banking connections"
          rows={insights.bankConnectionsByStatus.map((r) => ({ label: r.status, count: r.count }))}
          emptyLabel="No bank connections configured yet."
        />
      </div>

      {/* Top Instruments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Most Traded Instruments</CardTitle>
            <CardDescription>Top 10 securities by transaction volume</CardDescription>
          </CardHeader>
          <CardContent>
            {insights.topTradedInstruments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No transactions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="pb-2 font-medium">Instrument</th>
                      <th className="pb-2 font-medium">Type</th>
                      <th className="pb-2 font-medium text-right">Portfolios</th>
                      <th className="pb-2 font-medium text-right">Txns</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {insights.topTradedInstruments.map((item) => (
                      <tr key={item.isin}>
                        <td className="py-2 pr-3">
                          <div className="font-medium">{item.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {item.ticker ? `${item.ticker} · ` : ""}{item.isin}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-xs text-muted-foreground">{item.assetType}</td>
                        <td className="py-2 pr-3 text-right">{item.accountsCount.toLocaleString()}</td>
                        <td className="py-2 text-right font-medium">{item.transactionsCount.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Most Watched Instruments</CardTitle>
            <CardDescription>Top 10 securities on user watchlists</CardDescription>
          </CardHeader>
          <CardContent>
            {insights.topWatchedInstruments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No watchlist items added yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="pb-2 font-medium">Instrument</th>
                      <th className="pb-2 font-medium text-right">Watchers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {insights.topWatchedInstruments.map((item) => (
                      <tr key={item.isin}>
                        <td className="py-2 pr-3">
                          <div className="font-medium">{item.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {item.ticker ? `${item.ticker} · ` : ""}{item.isin}
                          </div>
                        </td>
                        <td className="py-2 text-right font-medium">{item.watchersCount.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
