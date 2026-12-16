"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Coins,
  ExternalLink,
  Landmark,
  Layers,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  FlagCode,
  MarketCategory,
  MarketNewsItem,
  MarketQuoteItem,
  MarketRegion,
} from "@product/contracts";

function formatNumber(value: number | null, decimals = 2): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("nl-BE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${new Intl.NumberFormat("nl-BE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

function formatTimeHHMM(pubDate: string): string {
  if (!pubDate) return "";
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" });
}

function formatRelativeTime(pubDate: string, isNl: boolean): string {
  if (!pubDate) return "";
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return "";
  const diffMin = Math.max(1, Math.round((Date.now() - d.getTime()) / 60000));
  if (diffMin < 60) {
    return isNl ? `${diffMin} min geleden` : `${diffMin}m ago`;
  }
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) {
    return isNl ? `${diffHours} uur geleden` : `${diffHours}h ago`;
  }
  return d.toLocaleDateString(isNl ? "nl-BE" : "en-GB", {
    day: "numeric",
    month: "short",
  });
}

function getSourceDotColor(source: string): string {
  const s = source.toLowerCase();
  if (s.includes("tijd")) return "bg-amber-500";
  if (s.includes("nos") || s.includes("vrt") || s.includes("hln")) return "bg-rose-500";
  if (s.includes("morningstar") || s.includes("trends")) return "bg-blue-500";
  return "bg-emerald-500";
}

function FlagBadge({ code }: { code: FlagCode }) {
  const wrapClass =
    "inline-flex h-5 w-7 shrink-0 overflow-hidden rounded-[4px] border border-black/10 dark:border-white/10 shadow-xs";

  switch (code) {
    case "BE":
      return (
        <span className={wrapClass} aria-label="BE">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="1" height="2" x="0" fill="#111827" />
            <rect width="1" height="2" x="1" fill="#FACC15" />
            <rect width="1" height="2" x="2" fill="#EF4444" />
          </svg>
        </span>
      );
    case "NL":
      return (
        <span className={wrapClass} aria-label="NL">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="0.67" y="0" fill="#DC2626" />
            <rect width="3" height="0.67" y="0.67" fill="#FFFFFF" />
            <rect width="3" height="0.67" y="1.33" fill="#2563EB" />
          </svg>
        </span>
      );
    case "FR":
      return (
        <span className={wrapClass} aria-label="FR">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="1" height="2" x="0" fill="#2563EB" />
            <rect width="1" height="2" x="1" fill="#FFFFFF" />
            <rect width="1" height="2" x="2" fill="#DC2626" />
          </svg>
        </span>
      );
    case "DE":
      return (
        <span className={wrapClass} aria-label="DE">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="0.67" y="0" fill="#111827" />
            <rect width="3" height="0.67" y="0.67" fill="#DC2626" />
            <rect width="3" height="0.67" y="1.33" fill="#FACC15" />
          </svg>
        </span>
      );
    case "EU":
      return (
        <span className={wrapClass} aria-label="EU">
          <svg viewBox="0 0 30 20" className="h-full w-full">
            <rect width="30" height="20" fill="#1D4ED8" />
            <circle cx="15" cy="10" r="5.5" fill="none" stroke="#FACC15" strokeWidth="1.6" strokeDasharray="1.5 1.8" />
          </svg>
        </span>
      );
    case "GB":
      return (
        <span className={wrapClass} aria-label="GB">
          <svg viewBox="0 0 30 20" className="h-full w-full">
            <rect width="30" height="20" fill="#1E3A8A" />
            <path d="M0 0L30 20M30 0L0 20" stroke="#FFF" strokeWidth="3.5" />
            <path d="M0 0L30 20M30 0L0 20" stroke="#DC2626" strokeWidth="1.8" />
            <path d="M15 0V20M0 10H30" stroke="#FFF" strokeWidth="5.5" />
            <path d="M15 0V20M0 10H30" stroke="#DC2626" strokeWidth="3.2" />
          </svg>
        </span>
      );
    case "US":
      return (
        <span className={wrapClass} aria-label="US">
          <svg viewBox="0 0 30 20" className="h-full w-full">
            <rect width="30" height="20" fill="#FFFFFF" />
            <rect width="30" height="2.8" y="0" fill="#DC2626" />
            <rect width="30" height="2.8" y="5.6" fill="#DC2626" />
            <rect width="30" height="2.8" y="11.2" fill="#DC2626" />
            <rect width="30" height="3.2" y="16.8" fill="#DC2626" />
            <rect width="13" height="11.2" fill="#1E3A8A" />
          </svg>
        </span>
      );
    case "CA":
      return (
        <span className={wrapClass} aria-label="CA">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="0.75" height="2" x="0" fill="#DC2626" />
            <rect width="1.5" height="2" x="0.75" fill="#FFFFFF" />
            <rect width="0.75" height="2" x="2.25" fill="#DC2626" />
            <circle cx="1.5" cy="1" r="0.35" fill="#DC2626" />
          </svg>
        </span>
      );
    case "JP":
      return (
        <span className={wrapClass} aria-label="JP">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="2" fill="#FFFFFF" />
            <circle cx="1.5" cy="1" r="0.55" fill="#DC2626" />
          </svg>
        </span>
      );
    case "HK":
    case "CN":
      return (
        <span className={wrapClass} aria-label={code}>
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="2" fill="#DC2626" />
            <circle cx="0.8" cy="0.65" r="0.24" fill="#FACC15" />
          </svg>
        </span>
      );
    case "AU":
      return (
        <span className={wrapClass} aria-label="AU">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="2" fill="#1E3A8A" />
            <circle cx="2.2" cy="1.1" r="0.22" fill="#FFFFFF" />
            <circle cx="1.8" cy="0.6" r="0.14" fill="#FFFFFF" />
          </svg>
        </span>
      );
    case "KR":
      return (
        <span className={wrapClass} aria-label="KR">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="2" fill="#FFFFFF" />
            <circle cx="1.5" cy="1" r="0.45" fill="#DC2626" />
          </svg>
        </span>
      );
    default:
      return (
        <span className={wrapClass} aria-label="Global">
          <svg viewBox="0 0 3 2" className="h-full w-full">
            <rect width="3" height="2" fill="#1E293B" />
            <circle cx="1.5" cy="1" r="0.6" fill="none" stroke="#38BDF8" strokeWidth="0.2" />
          </svg>
        </span>
      );
  }
}

function Sparkline({
  points,
  positive,
}: {
  points: number[];
  positive: boolean;
}) {
  const stroke = positive ? "#10b981" : "#f87171";

  if (points.length < 2) {
    return (
      <svg viewBox="0 0 120 36" className="h-10 w-full" preserveAspectRatio="none">
        <line
          x1="2"
          y1="18"
          x2="118"
          y2="18"
          stroke={stroke}
          strokeOpacity="0.4"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const width = 120;
  const height = 36;
  const padY = 4;

  const coords = points
    .map((val, i) => {
      const x = (i / (points.length - 1)) * width;
      const y = height - padY - ((val - min) / range) * (height - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-10 w-full overflow-visible" preserveAspectRatio="none">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export default function MarktenPage() {
  const { locale } = useApp();
  const isNl = locale === "nl";
  const [region, setRegion] = useState<MarketRegion>("BE");
  const [activeCategory, setActiveCategory] = useState<MarketCategory | null>(null);
  const [indices, setIndices] = useState<MarketQuoteItem[]>([]);
  const [categories, setCategories] = useState<MarketQuoteItem[]>([]);
  const [tickerStrip, setTickerStrip] = useState<MarketQuoteItem[]>([]);
  const [news, setNews] = useState<MarketNewsItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    finappFetch("/api/markets", { cache: "no-store" })
      .then((res) =>
        res.ok ? res.json() : { indices: [], categories: [], tickerStrip: [], news: [] }
      )
      .then(
        (json: {
          indices?: MarketQuoteItem[];
          categories?: MarketQuoteItem[];
          tickerStrip?: MarketQuoteItem[];
          news?: MarketNewsItem[];
        }) => {
          setIndices(json.indices ?? []);
          setCategories(json.categories ?? []);
          setTickerStrip(json.tickerStrip ?? []);
          setNews(json.news ?? []);
        }
      )
      .finally(() => setLoading(false));
  }, []);

  const regions: Array<{ id: MarketRegion; nl: string; en: string }> = [
    { id: "BE", nl: "België", en: "Belgium" },
    { id: "NA", nl: "Noord-Amerika", en: "North America" },
    { id: "EU", nl: "Europa", en: "Europe" },
    { id: "APAC", nl: "Azië-Pacific", en: "Asia-Pacific" },
  ];

  const categoryPills: Array<{
    id: MarketCategory;
    nl: string;
    en: string;
    icon: React.ReactNode;
    badgeClass: string;
  }> = [
    {
      id: "stocks",
      nl: "Aandelen",
      en: "Stocks",
      icon: <Briefcase className="h-3.5 w-3.5" />,
      badgeClass: "bg-amber-500/20 text-amber-500 dark:text-amber-400",
    },
    {
      id: "etfs",
      nl: "ETF's",
      en: "ETFs",
      icon: <Layers className="h-3.5 w-3.5" />,
      badgeClass: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400",
    },
    {
      id: "bonds",
      nl: "Obligaties & rente",
      en: "Bonds & rates",
      icon: <Landmark className="h-3.5 w-3.5" />,
      badgeClass: "bg-blue-500/20 text-blue-600 dark:text-[var(--app-accent-text)]",
    },
    {
      id: "commodities",
      nl: "Grondstoffen & valuta",
      en: "Commodities & FX",
      icon: <Coins className="h-3.5 w-3.5" />,
      badgeClass: "bg-purple-500/20 text-purple-600 dark:text-purple-400",
    },
  ];

  const visibleIndices = indices.filter((q) => q.region === region);
  const visibleCategoryItems = activeCategory
    ? categories.filter((c) => c.category === activeCategory)
    : [];

  const leadNews = news[0] ?? null;
  const listNews = news.slice(1, 7);

  return (
    <div className="space-y-6">
      {/* Header + Global Ticker Strip */}
      <div className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isNl ? "Markten" : "Markets"}
        </h1>

        {tickerStrip.length > 0 && (
          <div className="relative overflow-hidden border-y border-slate-200/70 py-2.5 text-xs dark:border-[var(--app-border)] [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]">
            <div className="animate-ticker flex w-max items-center whitespace-nowrap hover:[animation-play-state:paused]">
              {[0, 1].map((dup) => (
                <div
                  key={dup}
                  aria-hidden={dup === 1}
                  className="flex shrink-0 items-center gap-4 pr-4"
                >
                  {tickerStrip.map((t) => {
                    const up = (t.changePct ?? 0) >= 0;
                    return (
                      <React.Fragment key={`${dup}-${t.symbol}`}>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.name}
                          </span>
                          <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatNumber(t.price)}
                          </span>
                          {t.changePct !== null && (
                            <span
                              className={`font-medium tabular-nums ${
                                up
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {up ? "▲" : "▼"}
                              {formatNumber(Math.abs(t.changePct))}%
                            </span>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Region Underline Tabs */}
      <div className="flex flex-wrap gap-6 border-b border-slate-200 dark:border-[var(--app-border)]">
        {regions.map((r) => {
          const isActive = region === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setRegion(r.id)}
              className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
                isActive
                  ? "border-slate-900 text-slate-900 dark:border-white dark:text-white"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {isNl ? r.nl : r.en}
            </button>
          );
        })}
      </div>

      {/* 5-Card Regional Index Row */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white/70 p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {visibleIndices.map((q) => {
            const up = (q.changePct ?? 0) >= 0;
            return (
              <div
                key={q.symbol}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:hover:border-[var(--app-text-muted)]"
              >
                <div>
                  <FlagBadge code={q.flag} />
                  <div className="mt-2.5 truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                    {q.name}
                  </div>
                </div>

                <div className="my-2.5">
                  <Sparkline points={q.sparkline} positive={up} />
                </div>

                <div>
                  <div className="text-lg font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    {formatNumber(q.price)}
                  </div>
                  <div className="mt-0.5 text-xs tabular-nums">
                    <span
                      className={`font-medium ${
                        up
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatPct(q.changePct)}
                    </span>{" "}
                    <span className="text-slate-400 dark:text-slate-500">
                      {isNl ? "vandaag" : "today"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Centered Category Filter Pills */}
      <div className="space-y-4 pt-1">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {categoryPills.map((pill) => {
            const isSelected = activeCategory === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() =>
                  setActiveCategory((prev) => (prev === pill.id ? null : pill.id))
                }
                className={`inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                  isSelected
                    ? "border-blue-500/60 bg-blue-50 text-blue-700 dark:border-[var(--app-accent)]/50 dark:bg-[var(--app-accent-soft)] dark:text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:border-[var(--app-text-muted)]"
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-lg ${pill.badgeClass}`}
                >
                  {pill.icon}
                </span>
                <span>{isNl ? pill.nl : pill.en}</span>
              </button>
            );
          })}
        </div>

        {/* Expandable Category Quotes Row */}
        {activeCategory && visibleCategoryItems.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {visibleCategoryItems.map((item) => {
              const up = (item.changePct ?? 0) >= 0;
              return (
                <div
                  key={item.symbol}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <FlagBadge code={item.flag} />
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400">
                      {item.symbol} · {item.currency}
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatNumber(item.price, item.symbol.includes("=X") ? 4 : 2)}
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        up
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatPct(item.changePct)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Beursnieuws Featured + List Card */}
      <section className="space-y-3 pt-1">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {isNl ? "Beursnieuws" : "Market news"}
        </h2>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          {news.length === 0 && !loading ? (
            <div className="p-8 text-center text-xs text-slate-500">—</div>
          ) : (
            <div className="grid divide-y divide-slate-200 dark:divide-slate-800/80 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              {/* Left: Featured Lead Story */}
              {leadNews && (
                <a
                  href={leadNews.link}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex min-h-[240px] flex-col justify-end p-6 transition hover:bg-slate-50/70 dark:hover:bg-[var(--app-surface-elevated)] sm:p-8"
                >
                  <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wide uppercase text-slate-500 dark:text-slate-400">
                    <span
                      className={`h-2 w-2 rounded-full ${getSourceDotColor(
                        leadNews.source
                      )}`}
                    />
                    <span>{leadNews.source}</span>
                    {leadNews.pubDate && (
                      <>
                        <span>·</span>
                        <span className="normal-case font-normal">
                          {formatRelativeTime(leadNews.pubDate, isNl)}
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-2.5 text-xl font-bold leading-snug text-slate-900 transition group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400 sm:text-2xl">
                    {leadNews.title}
                  </h3>

                  {leadNews.snippet && (
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {leadNews.snippet}
                    </p>
                  )}
                </a>
              )}

              {/* Right: Headlines List */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {listNews.map((item) => (
                  <a
                    key={item.link}
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start gap-4 px-5 py-3.5 transition hover:bg-slate-50 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <span className="w-11 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                      {formatTimeHHMM(item.pubDate)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase text-slate-500 dark:text-slate-400">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${getSourceDotColor(
                            item.source
                          )}`}
                        />
                        <span className="truncate">{item.source}</span>
                      </div>
                      <div className="mt-0.5 text-sm font-semibold leading-snug text-slate-900 transition group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                        {item.title}
                      </div>
                    </div>

                    <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition group-hover:opacity-100 dark:text-slate-600" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
