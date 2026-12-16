"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Folder,
  FolderPlus,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { WatchlistItemView } from "@/features/finapp/lib/serviceTypes";

type SortKey =
  | "added_desc"
  | "daily_desc"
  | "daily_asc"
  | "since_desc"
  | "since_asc"
  | "name_asc";

interface PopularSecurity {
  isin: string;
  ticker: string;
  name: string;
}

interface WatchlistGroup {
  id: string;
  name: string;
  itemIds: string[];
}

const POPULAR_SECURITIES: PopularSecurity[] = [
  { isin: "IE00B4L5Y983", ticker: "IWDA.AS", name: "iShares Core MSCI World" },
  { isin: "IE00BK5BQT80", ticker: "VWCE.DE", name: "Vanguard FTSE All-World (Acc)" },
  { isin: "BE0974293251", ticker: "ABI.BR", name: "Anheuser-Busch InBev" },
  { isin: "NL0010832176", ticker: "ARGX.BR", name: "argenx" },
  { isin: "NL0010273215", ticker: "ASML.AS", name: "ASML Holding" },
  { isin: "US67066G1040", ticker: "NVDA", name: "NVIDIA" },
  { isin: "US0378331005", ticker: "AAPL", name: "Apple" },
  { isin: "BE0003565737", ticker: "KBC.BR", name: "KBC Group" },
];

function formatPriceEur(value: number, isNl: boolean): string {
  const formatted = new Intl.NumberFormat(isNl ? "nl-BE" : "en-IE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return value < 0 ? `-€${formatted}` : `€${formatted}`;
}

function formatSignedPct(value: number, isNl: boolean): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  const formatted = new Intl.NumberFormat(isNl ? "nl-BE" : "en-IE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(normalized));
  if (normalized > 0) return `+${formatted}%`;
  if (normalized < 0) return `-${formatted}%`;
  return `${formatted}%`;
}

function pctColorClass(value: number | null): string {
  if (value == null || Math.abs(value) < 0.005) {
    return "text-slate-500 dark:text-slate-400";
  }
  return value > 0
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400";
}

function SecurityBadge({
  isin,
  ticker,
  name,
  size = "md",
}: {
  isin: string;
  ticker: string | null;
  name: string;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-7 w-7 rounded-lg text-[10px]" : "h-9 w-9 rounded-xl text-[11px]";
  const key = (ticker ?? isin).toUpperCase();
  const upperName = name.toUpperCase();

  if (key.startsWith("IWDA") || upperName.includes("ISHARES")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-[#32b5e5] font-bold tracking-tight text-slate-950 shadow-sm`}
      >
        <span className="leading-none">iSh</span>
      </div>
    );
  }
  if (key.startsWith("VWCE") || upperName.includes("VANGUARD")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-white font-bold text-[#96151d] ring-1 ring-slate-200 dark:ring-slate-700`}
      >
        <span className="leading-none">V</span>
      </div>
    );
  }
  if (key.startsWith("ABI") || upperName.includes("INBEV")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-[#1b1f2a] font-bold text-amber-400 ring-1 ring-amber-500/30`}
      >
        <span className="leading-none">ABI</span>
      </div>
    );
  }
  if (key.startsWith("ARGX") || upperName.includes("ARGENX")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-white font-bold text-emerald-600 ring-1 ring-slate-200 dark:ring-slate-700`}
      >
        <span className="leading-none">ax</span>
      </div>
    );
  }
  if (key.startsWith("ASML") || upperName.includes("ASML")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-white font-extrabold tracking-tighter text-[#0f238c] ring-1 ring-slate-200 dark:ring-slate-700`}
      >
        <span className="leading-none text-[9px]">ASML</span>
      </div>
    );
  }
  if (key === "NVDA" || upperName.includes("NVIDIA")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-[#76b900] font-bold text-white shadow-sm`}
      >
        <span className="leading-none">NV</span>
      </div>
    );
  }
  if (key === "AAPL" || upperName.includes("APPLE")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-white font-bold text-slate-900 ring-1 ring-slate-200 dark:ring-slate-700`}
      >
        <svg viewBox="0 0 24 24" className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} fill="currentColor" aria-hidden="true">
          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.37 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3z" />
        </svg>
      </div>
    );
  }
  if (key.startsWith("KBC") || upperName.includes("KBC")) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-[#00aeef] font-bold text-white shadow-sm`}
      >
        <span className="leading-none">KBC</span>
      </div>
    );
  }

  // Deterministic colored monogram fallback
  const palettes = [
    "bg-blue-500/15 text-blue-600 dark:text-[var(--app-accent-text)] ring-1 ring-blue-500/25",
    "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-500/25",
    "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 ring-1 ring-indigo-500/25",
    "bg-amber-500/15 text-amber-600 dark:text-amber-300 ring-1 ring-amber-500/25",
    "bg-violet-500/15 text-violet-600 dark:text-violet-300 ring-1 ring-violet-500/25",
  ];
  let hash = 0;
  for (let i = 0; i < isin.length; i += 1) {
    hash = (hash * 31 + isin.charCodeAt(i)) | 0;
  }
  const colorClass = palettes[Math.abs(hash) % palettes.length]!;
  const label = (ticker ? (ticker.split(".")[0] ?? name) : name)
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase();

  return (
    <div
      className={`${dim} ${colorClass} flex shrink-0 items-center justify-center font-bold tracking-tight`}
    >
      <span className="leading-none">{label || "?"}</span>
    </div>
  );
}

export default function VolglijstPage() {
  const router = useRouter();
  const { locale } = useApp();
  const isNl = locale === "nl";

  const [items, setItems] = useState<WatchlistItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addingIsin, setAddingIsin] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>("added_desc");

  const [showManualForm, setShowManualForm] = useState(false);
  const [isin, setIsin] = useState("");
  const [ticker, setTicker] = useState("");
  const [name, setName] = useState("");
  const [submittingManual, setSubmittingManual] = useState(false);

  // Groups (folders) state
  const [groups, setGroups] = useState<WatchlistGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>("ALL");
  const [showNewGroupInput, setShowNewGroupInput] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState("");
  const [openFolderMenuItemId, setOpenFolderMenuItemId] = useState<string | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);

  const persistGroups = useCallback(async (nextGroups: WatchlistGroup[]) => {
    setGroups(nextGroups);
    await finappFetch("/api/watchlist/groups", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groups: nextGroups }),
    }).catch(() => {});
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const [itemsRes, groupsRes] = await Promise.all([
        finappFetch("/api/watchlist", { cache: "no-store" }),
        finappFetch("/api/watchlist/groups", { cache: "no-store" }),
      ]);
      if (itemsRes.ok) {
        const json = (await itemsRes.json()) as { items: WatchlistItemView[] };
        setItems(json.items);
      }
      if (groupsRes.ok) {
        const gJson = (await groupsRes.json()) as { groups?: WatchlistGroup[] };
        setGroups(gJson.groups ?? []);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (!openFolderMenuItemId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-folder-menu]")) {
        setOpenFolderMenuItemId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenFolderMenuItemId(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openFolderMenuItemId]);

  async function addItem(payload: {
    isin: string;
    ticker?: string;
    name: string;
  }) {
    setAddingIsin(payload.isin);
    try {
      const res = await finappFetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = (await res.json()) as { item?: WatchlistItemView };
        if (
          created.item &&
          activeGroupId !== "ALL" &&
          activeGroupId !== "UNGROUPED"
        ) {
          const nextGroups = groups.map((g) =>
            g.id === activeGroupId && !g.itemIds.includes(created.item!.id)
              ? { ...g, itemIds: [...g.itemIds, created.item!.id] }
              : g,
          );
          await persistGroups(nextGroups);
        }
        await load(true);
      }
    } finally {
      setAddingIsin(null);
    }
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!isin.trim() || !name.trim()) return;
    setSubmittingManual(true);
    try {
      await addItem({
        isin: isin.trim().toUpperCase(),
        ticker: ticker.trim() || undefined,
        name: name.trim(),
      });
      setIsin("");
      setTicker("");
      setName("");
      setShowManualForm(false);
    } finally {
      setSubmittingManual(false);
    }
  }

  async function handleRemove(id: string) {
    setRemovingId(id);
    try {
      const res = await finappFetch(`/api/watchlist/${id}`, { method: "DELETE" });
      if (res.ok) {
        setItems((prev) => prev.filter((item) => item.id !== id));
        const hasRef = groups.some((g) => g.itemIds.includes(id));
        if (hasRef) {
          await persistGroups(
            groups.map((g) => ({
              ...g,
              itemIds: g.itemIds.filter((itemId) => itemId !== id),
            })),
          );
        }
      }
    } finally {
      setRemovingId(null);
    }
  }

  function handleInspect(item: WatchlistItemView) {
    if (item.isOwned) {
      router.push(`/beleggingen?q=${encodeURIComponent(item.isin)}`);
      return;
    }
    const query = item.ticker ?? item.isin;
    window.open(
      `https://finance.yahoo.com/quote/${encodeURIComponent(query)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const newGroup: WatchlistGroup = {
      id: `grp-${Date.now()}`,
      name: trimmed,
      itemIds: [],
    };
    setNewGroupName("");
    setShowNewGroupInput(false);
    setActiveGroupId(newGroup.id);
    await persistGroups([...groups, newGroup]);
  };

  const handleRenameGroup = async (groupId: string) => {
    const trimmed = editingGroupName.trim();
    setEditingGroupId(null);
    if (!trimmed) return;
    await persistGroups(
      groups.map((g) => (g.id === groupId ? { ...g, name: trimmed } : g)),
    );
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (activeGroupId === groupId) setActiveGroupId("ALL");
    await persistGroups(groups.filter((g) => g.id !== groupId));
  };

  const toggleItemInGroup = async (itemId: string, groupId: string) => {
    const next = groups.map((g) => {
      if (g.id !== groupId) return g;
      const exists = g.itemIds.includes(itemId);
      return {
        ...g,
        itemIds: exists
          ? g.itemIds.filter((id) => id !== itemId)
          : [...g.itemIds, itemId],
      };
    });
    await persistGroups(next);
  };

  const handleDropOnGroup = async (itemId: string, targetGroupId: string) => {
    if (!itemId) return;
    if (targetGroupId === "UNGROUPED") {
      await persistGroups(
        groups.map((g) => ({
          ...g,
          itemIds: g.itemIds.filter((id) => id !== itemId),
        })),
      );
      return;
    }

    const movingFromSpecificFolder =
      activeGroupId !== "ALL" &&
      activeGroupId !== "UNGROUPED" &&
      activeGroupId !== targetGroupId;

    await persistGroups(
      groups.map((g) => {
        if (g.id === targetGroupId) {
          return g.itemIds.includes(itemId)
            ? g
            : { ...g, itemIds: [...g.itemIds, itemId] };
        }
        if (movingFromSpecificFolder && g.id === activeGroupId) {
          return { ...g, itemIds: g.itemIds.filter((id) => id !== itemId) };
        }
        return g;
      }),
    );
  };

  const groupedItemIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of groups) {
      for (const id of g.itemIds) set.add(id);
    }
    return set;
  }, [groups]);

  const visibleItems = useMemo(() => {
    if (activeGroupId === "ALL") return items;
    if (activeGroupId === "UNGROUPED") {
      return items.filter((item) => !groupedItemIds.has(item.id));
    }
    const group = groups.find((g) => g.id === activeGroupId);
    if (!group) return items;
    const idSet = new Set(group.itemIds);
    return items.filter((item) => idSet.has(item.id));
  }, [items, groups, activeGroupId, groupedItemIds]);

  const { risingCount, fallingCount } = useMemo(() => {
    let rising = 0;
    let falling = 0;
    for (const item of visibleItems) {
      if (item.dailyChangePct == null) continue;
      if (item.dailyChangePct > 0.005) rising += 1;
      else if (item.dailyChangePct < -0.005) falling += 1;
    }
    return { risingCount: rising, fallingCount: falling };
  }, [visibleItems]);

  const sortedItems = useMemo(() => {
    const copy = [...visibleItems];
    copy.sort((a, b) => {
      switch (sortBy) {
        case "daily_desc":
          return (b.dailyChangePct ?? -Infinity) - (a.dailyChangePct ?? -Infinity);
        case "daily_asc":
          return (a.dailyChangePct ?? Infinity) - (b.dailyChangePct ?? Infinity);
        case "since_desc":
          return (b.sinceAddedPct ?? -Infinity) - (a.sinceAddedPct ?? -Infinity);
        case "since_asc":
          return (a.sinceAddedPct ?? Infinity) - (b.sinceAddedPct ?? Infinity);
        case "name_asc":
          return a.name.localeCompare(b.name, isNl ? "nl" : "en");
        case "added_desc":
        default:
          return b.addedAt.localeCompare(a.addedAt);
      }
    });
    return copy;
  }, [visibleItems, sortBy, isNl]);

  const popularSuggestions = useMemo(() => {
    const followedIsins = new Set(items.map((i) => i.isin.toUpperCase()));
    return POPULAR_SECURITIES.filter(
      (sec) => !followedIsins.has(sec.isin.toUpperCase())
    ).slice(0, 6);
  }, [items]);

  const effectLabel = isNl
    ? items.length === 1
      ? "effect"
      : "effecten"
    : items.length === 1
      ? "security"
      : "securities";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {isNl ? "Volglijst" : "Watchlist"}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isNl
              ? "Effecten die je in het oog houdt, met hoe ze bewegen sinds je ze volgt."
              : "Securities you're keeping an eye on, and how they've moved since you started following them."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowManualForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
        >
          <Plus className="h-3.5 w-3.5 text-blue-500" />
          <span>{isNl ? "Effect toevoegen" : "Add security"}</span>
        </button>
      </div>

      {/* Collapsible Manual Add Panel */}
      {showManualForm && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <form
            onSubmit={handleManualAdd}
            className="grid gap-2.5 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder="ISIN (bv. IE00B4L5Y983)"
              value={isin}
              onChange={(e) => setIsin(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-100"
            />
            <input
              type="text"
              placeholder="Ticker (bv. IWDA.AS)"
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-100"
            />
            <input
              type="text"
              required
              placeholder={isNl ? "Naam" : "Name"}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-100"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={submittingManual}
                className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
              >
                {submittingManual
                  ? "..."
                  : isNl
                    ? "Toevoegen"
                    : "Add"}
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
                aria-label={isNl ? "Sluiten" : "Close"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Groups / Folders Bar */}
      <section className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveGroupId("ALL")}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
            activeGroupId === "ALL"
              ? "border-blue-500/40 bg-blue-500/12 text-blue-700 dark:text-blue-300"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
          }`}
        >
          <span>{isNl ? "Alles" : "All"}</span>
          <span className="opacity-70">{items.length}</span>
        </button>

        {groups.map((grp) => {
          const active = activeGroupId === grp.id;
          const count = items.filter((i) => grp.itemIds.includes(i.id)).length;
          return (
            <div key={grp.id} className="inline-flex items-center gap-1">
              {editingGroupId === grp.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRenameGroup(grp.id);
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={editingGroupName}
                    onChange={(e) => setEditingGroupName(e.target.value)}
                    onBlur={() => void handleRenameGroup(grp.id)}
                    className="w-28 rounded-lg border border-blue-500 bg-white px-2 py-1 text-xs text-slate-900 outline-none dark:bg-[var(--app-surface)] dark:text-slate-100"
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveGroupId(grp.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverGroupId !== grp.id) setDragOverGroupId(grp.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverGroupId === grp.id) setDragOverGroupId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId =
                      e.dataTransfer.getData("text/plain") || draggingItemId;
                    setDragOverGroupId(null);
                    setDraggingItemId(null);
                    if (droppedId) void handleDropOnGroup(droppedId, grp.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    dragOverGroupId === grp.id
                      ? "scale-105 border-emerald-500 bg-emerald-500/20 text-emerald-700 ring-2 ring-emerald-500/40 dark:text-emerald-200"
                      : active
                        ? "border-blue-500/40 bg-blue-500/12 text-blue-700 dark:text-blue-300"
                        : draggingItemId
                          ? "border-dashed border-blue-400/60 bg-white text-slate-700 dark:bg-[var(--app-surface)] dark:text-slate-200"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
                  }`}
                >
                  <Folder className="h-3.5 w-3.5" />
                  <span>{grp.name}</span>
                  <span className="opacity-70">{count}</span>
                </button>
              )}

              {active && editingGroupId !== grp.id && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGroupId(grp.id);
                      setEditingGroupName(grp.name);
                    }}
                    title={isNl ? "Map hernoemen" : "Rename group"}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteGroup(grp.id)}
                    title={isNl ? "Map verwijderen" : "Delete group"}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          );
        })}

        {groups.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveGroupId("UNGROUPED")}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (dragOverGroupId !== "UNGROUPED") setDragOverGroupId("UNGROUPED");
            }}
            onDragLeave={() => {
              if (dragOverGroupId === "UNGROUPED") setDragOverGroupId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const droppedId =
                e.dataTransfer.getData("text/plain") || draggingItemId;
              setDragOverGroupId(null);
              setDraggingItemId(null);
              if (droppedId) void handleDropOnGroup(droppedId, "UNGROUPED");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              dragOverGroupId === "UNGROUPED"
                ? "scale-105 border-emerald-500 bg-emerald-500/20 text-emerald-700 ring-2 ring-emerald-500/40 dark:text-emerald-200"
                : activeGroupId === "UNGROUPED"
                  ? "border-blue-500/40 bg-blue-500/12 text-blue-700 dark:text-blue-300"
                  : draggingItemId
                    ? "border-dashed border-slate-400 bg-white text-slate-700 dark:bg-[var(--app-surface)] dark:text-slate-200"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
            }`}
          >
            <span>{isNl ? "Zonder map" : "Ungrouped"}</span>
            <span className="opacity-70">
              {items.filter((i) => !groupedItemIds.has(i.id)).length}
            </span>
          </button>
        )}

        {showNewGroupInput ? (
          <form
            onSubmit={(e) => void handleCreateGroup(e)}
            className="inline-flex items-center gap-1.5"
          >
            <input
              type="text"
              autoFocus
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={isNl ? "Mapnaam..." : "Group name..."}
              className="w-32 rounded-xl border border-blue-500 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none dark:bg-[var(--app-surface)] dark:text-slate-100"
            />
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              {isNl ? "Opslaan" : "Create"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNewGroupInput(false);
                setNewGroupName("");
              }}
              className="rounded-lg p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowNewGroupInput(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-blue-400 hover:text-blue-600 dark:border-[var(--app-border)] dark:text-slate-400 dark:hover:text-blue-400"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{isNl ? "Nieuwe map" : "New group"}</span>
          </button>
        )}
      </section>

      {/* Main Watchlist Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        {/* Summary & Sort Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-[var(--app-border)]">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {visibleItems.length} {effectLabel}
            </span>
            <span>·</span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {risingCount} {isNl ? "stijgen" : "rising"}
            </span>
            <span>·</span>
            <span className="font-medium text-rose-600 dark:text-rose-400">
              {fallingCount} {isNl ? "dalen" : "falling"}
            </span>
            <span>{isNl ? "vandaag" : "today"}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing || loading}
              title={isNl ? "Koersen vernieuwen" : "Refresh quotes"}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label={isNl ? "Sorteer volglijst" : "Sort watchlist"}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200"
            >
              <option value="added_desc">
                {isNl ? "Laatst toegevoegd" : "Recently added"}
              </option>
              <option value="daily_desc">
                {isNl ? "Vandaag: stijgers eerst" : "Today: highest first"}
              </option>
              <option value="daily_asc">
                {isNl ? "Vandaag: dalers eerst" : "Today: lowest first"}
              </option>
              <option value="since_desc">
                {isNl ? "Sinds je volgt: hoogst" : "Since added: highest"}
              </option>
              <option value="since_asc">
                {isNl ? "Sinds je volgt: laagst" : "Since added: lowest"}
              </option>
              <option value="name_asc">
                {isNl ? "Naam (A–Z)" : "Name (A–Z)"}
              </option>
            </select>
          </div>
        </div>

        {/* Column Headers */}
        <div className="hidden grid-cols-[minmax(0,1fr)_104px_92px_132px_92px] items-center gap-3 border-b border-slate-200/80 px-5 py-2.5 text-[11px] font-medium text-slate-500 dark:border-[var(--app-border)] dark:text-slate-400 sm:grid">
          <div>{isNl ? "Effect" : "Security"}</div>
          <div className="text-right">{isNl ? "Koers" : "Price"}</div>
          <div className="text-right">{isNl ? "Vandaag" : "Today"}</div>
          <div className="text-right">
            {isNl ? "Sinds je volgt" : "Since added"}
          </div>
          <div />
        </div>

        {/* Body */}
        {loading ? (
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[var(--app-surface-elevated)]" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200 dark:bg-[var(--app-surface-elevated)]" />
                    <div className="h-2.5 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-[var(--app-surface-elevated)]" />
                  </div>
                </div>
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-[var(--app-surface-elevated)]" />
              </div>
            ))}
          </div>
        ) : sortedItems.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {isNl
              ? "Je volglijst is nog leeg. Voeg hieronder een populair effect toe om te starten."
              : "Your watchlist is empty. Add a popular security below to get started."}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/60">
            {sortedItems.map((item) => (
              <div
                key={item.id}
                draggable={groups.length > 0}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", item.id);
                  e.dataTransfer.effectAllowed = "move";
                  setDraggingItemId(item.id);
                }}
                onDragEnd={() => {
                  setDraggingItemId(null);
                  setDragOverGroupId(null);
                }}
                className={`grid grid-cols-1 items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50/80 dark:hover:bg-[var(--app-surface-elevated)] sm:grid-cols-[minmax(0,1fr)_104px_92px_132px_92px] ${
                  draggingItemId === item.id ? "opacity-50" : ""
                }`}
              >
                {/* Security identity */}
                <div className="flex min-w-0 items-center gap-3.5">
                  {groups.length > 0 && (
                    <span
                      className="hidden cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400 sm:inline-flex"
                      title={isNl ? "Sleep naar een map" : "Drag to a group"}
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                  )}
                  <SecurityBadge
                    isin={item.isin}
                    ticker={item.ticker}
                    name={item.name}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </span>
                      {item.isOwned && (
                        <span className="shrink-0 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 ring-1 ring-inset ring-indigo-500/20 dark:text-indigo-300">
                          {isNl ? "In bezit" : "Owned"}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {item.ticker ?? item.isin}
                        {item.exchange ? ` · ${item.exchange}` : ""}
                      </span>
                      {groups
                        .filter((g) => g.itemIds.includes(item.id))
                        .map((g) => (
                          <span
                            key={g.id}
                            className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-[var(--app-surface-elevated)] dark:text-slate-300"
                          >
                            <Folder className="h-2.5 w-2.5" />
                            {g.name}
                          </span>
                        ))}
                    </div>
                  </div>
                </div>

                {/* Price */}
                <div className="flex items-center justify-between sm:block sm:text-right">
                  <span className="text-xs text-slate-400 sm:hidden">
                    {isNl ? "Koers" : "Price"}
                  </span>
                  <span className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {item.currentPriceEur != null
                      ? formatPriceEur(item.currentPriceEur, isNl)
                      : "—"}
                  </span>
                </div>

                {/* Today */}
                <div className="flex items-center justify-between sm:block sm:text-right">
                  <span className="text-xs text-slate-400 sm:hidden">
                    {isNl ? "Vandaag" : "Today"}
                  </span>
                  <span
                    className={`text-sm font-medium tabular-nums ${pctColorClass(
                      item.dailyChangePct
                    )}`}
                  >
                    {item.dailyChangePct != null
                      ? formatSignedPct(item.dailyChangePct, isNl)
                      : "—"}
                  </span>
                </div>

                {/* Since added */}
                <div className="flex items-center justify-between sm:block sm:text-right">
                  <span className="text-xs text-slate-400 sm:hidden">
                    {isNl ? "Sinds je volgt" : "Since added"}
                  </span>
                  <div>
                    <div
                      className={`text-sm font-medium tabular-nums ${pctColorClass(
                        item.sinceAddedPct
                      )}`}
                    >
                      {item.sinceAddedPct != null
                        ? formatSignedPct(item.sinceAddedPct, isNl)
                        : "—"}
                    </div>
                    {item.addedPriceEur != null && (
                      <div className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {isNl ? "van" : "from"}{" "}
                        {formatPriceEur(item.addedPriceEur, isNl)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div
                  data-folder-menu
                  className="relative flex items-center justify-end gap-1"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFolderMenuItemId((prev) =>
                        prev === item.id ? null : item.id,
                      )
                    }
                    title={isNl ? "Toewijzen aan map" : "Assign to group"}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
                  >
                    <Folder className="h-3.5 w-3.5" />
                  </button>
                  {openFolderMenuItemId === item.id && (
                    <div
                      className="absolute right-0 top-full z-20 mt-1 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                    >
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isNl ? "Mappen" : "Groups"}
                      </div>
                      {groups.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenFolderMenuItemId(null);
                            setShowNewGroupInput(true);
                          }}
                          className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs text-blue-600 hover:bg-slate-100 dark:text-blue-400 dark:hover:bg-[var(--app-surface-elevated)]"
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          {isNl ? "Eerste map aanmaken" : "Create first group"}
                        </button>
                      ) : (
                        groups.map((grp) => {
                          const inGroup = grp.itemIds.includes(item.id);
                          return (
                            <button
                              key={grp.id}
                              type="button"
                              onClick={() => void toggleItemInGroup(item.id, grp.id)}
                              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                            >
                              <span className="truncate">{grp.name}</span>
                              {inGroup && <Check className="h-3.5 w-3.5 text-emerald-500" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleInspect(item)}
                    title={
                      item.isOwned
                        ? isNl
                          ? "Bekijk in portefeuille"
                          : "View in portfolio"
                        : isNl
                          ? "Bekijk koersdetails"
                          : "View quote details"
                    }
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={removingId === item.id}
                    onClick={() => void handleRemove(item.id)}
                    title={isNl ? "Verwijderen uit volglijst" : "Remove from watchlist"}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Popular to Follow Section */}
      {popularSuggestions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isNl ? "Populair om te volgen" : "Popular to follow"}
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularSuggestions.map((sec) => {
              const isAdding = addingIsin === sec.isin;
              return (
                <button
                  key={sec.isin}
                  type="button"
                  disabled={isAdding}
                  onClick={() => void addItem(sec)}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-blue-400/60 hover:bg-slate-50 disabled:opacity-60 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:hover:border-[var(--app-text-muted)] dark:hover:bg-[var(--app-surface-elevated)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <SecurityBadge
                      isin={sec.isin}
                      ticker={sec.ticker}
                      name={sec.name}
                      size="sm"
                    />
                    <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {sec.name}
                    </span>
                  </div>

                  {isAdding ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-500" />
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 text-blue-500 transition group-hover:scale-110 dark:text-[var(--app-accent-text)]" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
