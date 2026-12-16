"use client";

import React, { useEffect, useState } from "react";
import { Check, RotateCcw, Save, ShieldCheck } from "lucide-react";
import { apiRequest } from "@/lib/api/client";

type TierKey = "free" | "bronze" | "silver" | "gold";

interface TierMatrixConfig {
  billingEnforced: boolean;
  tiers: Record<TierKey, string[]>;
}

interface CapabilityInfo {
  key: string;
  name: string;
}

interface TierMatrixResponse {
  matrix: TierMatrixConfig;
  defaults: TierMatrixConfig;
  capabilities: CapabilityInfo[];
}

const TIER_COLUMNS: Array<{ key: TierKey; label: string; badgeCls: string }> = [
  { key: "free", label: "Free", badgeCls: "bg-slate-500/15 text-slate-600 dark:text-slate-300" },
  { key: "bronze", label: "Bronze", badgeCls: "bg-orange-500/15 text-orange-600 dark:text-orange-300" },
  { key: "silver", label: "Silver", badgeCls: "bg-slate-400/20 text-slate-700 dark:text-slate-200" },
  { key: "gold", label: "Gold", badgeCls: "bg-amber-500/15 text-amber-600 dark:text-amber-300" },
];

export default function TierMatrixPage() {
  const [matrix, setMatrix] = useState<TierMatrixConfig | null>(null);
  const [defaults, setDefaults] = useState<TierMatrixConfig | null>(null);
  const [capabilities, setCapabilities] = useState<CapabilityInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<TierMatrixResponse>("/admin/finapp/tier-matrix")
      .then((res) => {
        if (!active) return;
        setMatrix(res.matrix);
        setDefaults(res.defaults);
        setCapabilities(res.capabilities);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load tier matrix");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function toggleCapability(tier: TierKey, capKey: string) {
    if (!matrix) return;
    setSavedOk(false);
    const current = matrix.tiers[tier];
    const exists = current.includes(capKey);
    const nextTierCaps = exists
      ? current.filter((c) => c !== capKey)
      : [...current, capKey];
    setMatrix({
      ...matrix,
      tiers: {
        ...matrix.tiers,
        [tier]: nextTierCaps,
      },
    });
  }

  async function handleSave() {
    if (!matrix) return;
    setSaving(true);
    setError(null);
    setSavedOk(false);
    try {
      const res = await apiRequest<{ matrix: TierMatrixConfig }>(
        "/admin/finapp/tier-matrix",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(matrix),
        }
      );
      setMatrix(res.matrix);
      setSavedOk(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save tier matrix");
    } finally {
      setSaving(false);
    }
  }

  function handleResetDefaults() {
    if (!defaults) return;
    setSavedOk(false);
    setMatrix(defaults);
  }

  if (loading || !matrix) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Loading Tier & Capability Matrix...
      </div>
    );
  }

  return (
    <div className="space-y-6 p-2 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Plans & Capabilities Matrix
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Assign MeerwaardeBelasting sections and calculators to Free, Bronze,
            Silver, and Gold tiers. Only accessible to administrators.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset defaults</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {savedOk ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {saving ? "Saving..." : savedOk ? "Saved" : "Save matrix"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Enforcement Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-500" />
          <div>
            <div className="text-sm font-semibold">
              Enforce Tier Matrix in Customer App
            </div>
            <p className="text-xs text-muted-foreground">
              When disabled, all authenticated users receive every capability.
              Enable this when you are ready to gate features by Free / Bronze /
              Silver / Gold subscription.
            </p>
          </div>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={matrix.billingEnforced}
            onChange={(e) => {
              setSavedOk(false);
              setMatrix({ ...matrix, billingEnforced: e.target.checked });
            }}
            className="h-4 w-4 rounded border-border"
          />
          <span>{matrix.billingEnforced ? "Enforced" : "Disabled (All Free)"}</span>
        </label>
      </div>

      {/* Matrix Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-3 font-semibold">Capability / Feature</th>
              {TIER_COLUMNS.map((tier) => (
                <th key={tier.key} className="px-4 py-3 text-center font-semibold">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tier.badgeCls}`}
                  >
                    {tier.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {capabilities.map((cap) => (
              <tr key={cap.key} className="hover:bg-muted/20">
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground">{cap.name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {cap.key}
                  </div>
                </td>
                {TIER_COLUMNS.map((tier) => {
                  const checked = matrix.tiers[tier.key].includes(cap.key);
                  return (
                    <td key={tier.key} className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${cap.key} in ${tier.label}`}
                        checked={checked}
                        onChange={() => toggleCapability(tier.key, cap.key)}
                        className="h-4 w-4 cursor-pointer rounded border-border accent-primary"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
