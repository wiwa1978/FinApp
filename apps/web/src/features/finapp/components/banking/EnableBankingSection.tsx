"use client";

import { finappApiUrl, finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, RefreshCw } from "lucide-react";

interface EnableBankingConnection {
  id: string;
  aspspName: string;
  aspspCountry: string;
  status: string;
  lastSyncedAt: string | null;
}

export function EnableBankingSection({ cardClass }: { cardClass: string }) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [connections, setConnections] = useState<EnableBankingConnection[]>([]);
  const [aspsps, setAspsps] = useState<Array<{ name: string; country: string }>>([]);
  const [selectedBank, setSelectedBank] = useState("KBC");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await finappFetch("/api/banking/enable-banking/status", {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        configured: boolean;
        connections: EnableBankingConnection[];
      };
      setConfigured(data.configured);
      setConnections(data.connections);
      if (data.configured) {
        const banksRes = await finappFetch("/api/banking/enable-banking/aspsps?country=BE");
        if (banksRes.ok) {
          const b = (await banksRes.json()) as {
            aspsps?: Array<{ name: string; country: string }>;
          };
          setAspsps(b.aspsps ?? []);
        }
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleConnect() {
    setBusy(true);
    setMessage(null);
    try {
      const redirectUrl = finappApiUrl("/api/banking/enable-banking/callback");
      const res = await finappFetch("/api/banking/enable-banking/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aspspName: selectedBank,
          aspspCountry: "BE",
          redirectUrl,
        }),
      });
      const data = (await res.json()) as { authUrl?: string; error?: string };
      if (!res.ok || !data.authUrl) {
        throw new Error(data.error ?? "Could not start Enable Banking auth");
      }
      window.location.href = data.authUrl;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error");
      setBusy(false);
    }
  }

  async function handleSync(connectionId: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await finappFetch(`/api/banking/enable-banking/sync/${encodeURIComponent(connectionId)}`,
        { method: "POST" }
      );
      const data = (await res.json()) as { syncedTxCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Sync failed");
      setMessage(`Synced ${data.syncedTxCount ?? 0} new transactions.`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="banking" className="scroll-mt-20 space-y-2.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        ENABLE BANKING (PSD2)
      </div>
      <div className={`${cardClass} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "var(--app-accent-soft)",
                color: "var(--app-accent-text)",
              }}
            >
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-semibold">Enable Banking (PSD2)</div>
              <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                {configured === null
                  ? "Checking configuration..."
                  : configured
                    ? "Configured — connect Belgian banks for automatic balance & transaction sync."
                    : "Not configured yet — set ENABLE_BANKING_APP_ID and ENABLE_BANKING_PRIVATE_KEY in .env to enable live bank sync."}
              </div>
            </div>
          </div>
        </div>

        {message && (
          <div
            className="rounded-xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--app-surface-alt)",
              borderColor: "var(--app-border)",
            }}
          >
            {message}
          </div>
        )}

        {configured && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              className="rounded-xl border px-3 py-1.5 text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--app-surface-alt)",
                borderColor: "var(--app-border)",
              }}
            >
              {(aspsps.length > 0
                ? aspsps
                : [
                    { name: "KBC", country: "BE" },
                    { name: "Belfius", country: "BE" },
                    { name: "BNP Paribas Fortis", country: "BE" },
                    { name: "ING", country: "BE" },
                    { name: "Argenta", country: "BE" },
                  ]
              ).map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name} ({b.country})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConnect()}
              className="rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[#111211]"
            >
              {busy ? "Connecting..." : "Connect bank"}
            </button>
          </div>
        )}

        {connections.length > 0 && (
          <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--app-border)" }}>
            {connections.map((conn) => (
              <div
                key={conn.id}
                className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              >
                <div>
                  <span className="font-semibold">{conn.aspspName}</span>{" "}
                  <span style={{ color: "var(--app-text-muted)" }}>
                    · {conn.status}
                    {conn.lastSyncedAt ? ` · Last synced ${conn.lastSyncedAt.slice(0, 10)}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSync(conn.id)}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium hover:opacity-80"
                  style={{ borderColor: "var(--app-border)" }}
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Sync now</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
