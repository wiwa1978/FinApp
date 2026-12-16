"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { finappFetch } from "@/features/finapp/lib/api";
import type { WatchlistItemView } from "@/features/finapp/lib/serviceTypes";

export function useWatchlistToggle() {
  const [watchlist, setWatchlist] = useState<WatchlistItemView[]>([]);
  const [togglingSymbol, setTogglingSymbol] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await finappFetch("/api/watchlist");
        if (!res.ok) return;
        const data = (await res.json()) as { items?: WatchlistItemView[] };
        if (!cancelled && Array.isArray(data.items)) {
          setWatchlist(data.items);
        }
      } catch {
        // Ignore transient watchlist load errors
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const bySymbol = useMemo(() => {
    const map = new Map<string, WatchlistItemView>();
    for (const item of watchlist) {
      if (item.ticker) map.set(item.ticker.toUpperCase(), item);
      if (item.isin) map.set(item.isin.toUpperCase(), item);
    }
    return map;
  }, [watchlist]);

  const isStarred = useCallback(
    (symbol: string) => bySymbol.has(symbol.trim().toUpperCase()),
    [bySymbol],
  );

  const toggleWatchlist = useCallback(
    async (symbol: string, name: string) => {
      const upper = symbol.trim().toUpperCase();
      if (!upper) return;
      setTogglingSymbol(upper);
      try {
        const existing = bySymbol.get(upper);
        if (existing) {
          const res = await finappFetch(`/api/watchlist/${encodeURIComponent(existing.id)}`, {
            method: "DELETE",
          });
          if (res.ok) {
            setWatchlist((prev) => prev.filter((w) => w.id !== existing.id));
          }
        } else {
          const res = await finappFetch("/api/watchlist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              isin: upper,
              ticker: upper,
              name: name || upper,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { item?: WatchlistItemView };
            if (data.item) {
              setWatchlist((prev) => [data.item!, ...prev]);
            }
          }
        }
      } finally {
        setTogglingSymbol(null);
      }
    },
    [bySymbol],
  );

  return {
    isStarred,
    togglingSymbol,
    toggleWatchlist,
  };
}
