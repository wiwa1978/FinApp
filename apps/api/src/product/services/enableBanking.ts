import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import {
  bankAccounts,
  bankConnections,
  bankTransactions,
} from "@product/db";

const ENABLE_BANKING_BASE_URL = "https://api.enablebanking.com";

export interface EnableBankingConfigStatus {
  configured: boolean;
  appId: string | null;
}

export function getEnableBankingConfig(): {
  configured: boolean;
  appId: string | null;
  privateKeyPem: string | null;
} {
  const appId = process.env.ENABLE_BANKING_APP_ID?.trim() || null;
  const rawKey = process.env.ENABLE_BANKING_PRIVATE_KEY?.trim() || null;
  const privateKeyPem = rawKey ? rawKey.replace(/\\n/g, "\n") : null;
  return {
    configured: Boolean(appId && privateKeyPem),
    appId,
    privateKeyPem,
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function createEnableBankingJwt(
  appId: string,
  privateKeyPem: string
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(
    JSON.stringify({ typ: "JWT", alg: "RS256", kid: appId })
  );
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: "enablebanking.com",
      aud: "api.enablebanking.com",
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(privateKeyPem));
  return `${signingInput}.${signature}`;
}

async function enableBankingFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const cfg = getEnableBankingConfig();
  if (!cfg.configured || !cfg.appId || !cfg.privateKeyPem) {
    throw new Error("Enable Banking (PSD2) is not configured");
  }
  const jwt = createEnableBankingJwt(cfg.appId, cfg.privateKeyPem);
  const res = await fetch(`${ENABLE_BANKING_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Enable Banking API error (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

export async function listBelgianAspsps(country = "BE") {
  const data = await enableBankingFetch<{
    aspsps?: Array<{ name: string; country: string; logo?: string }>;
  }>(`/aspsps?country=${encodeURIComponent(country)}`);
  return data.aspsps ?? [];
}

export async function startEnableBankingAuth(
  db: PlatformDb,
  userId: string,
  input: {
    aspspName: string;
    aspspCountry?: string;
    redirectUrl: string;
  }
) {
  const country = input.aspspCountry ?? "BE";
  const connectionId = `eb-conn-${crypto.randomUUID()}`;
  const validUntil = new Date(
    Date.now() + 90 * 24 * 60 * 60 * 1000
  ).toISOString();

  const authRes = await enableBankingFetch<{ url: string }>("/auth", {
    method: "POST",
    body: JSON.stringify({
      access: { valid_until: validUntil },
      aspsp: { name: input.aspspName, country },
      state: connectionId,
      redirect_url: input.redirectUrl,
      psu_type: "personal",
    }),
  });

  const now = new Date().toISOString();
  await db.insert(bankConnections)
    .values({
      id: connectionId,
      userId,
      provider: "ENABLE_BANKING",
      aspspName: input.aspspName,
      aspspCountry: country,
      sessionId: null,
      status: "PENDING",
      validUntil,
      lastSyncedAt: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });

  return { connectionId, authUrl: authRes.url };
}

export async function completeEnableBankingCallback(
  db: PlatformDb,
  userId: string,
  input: { code: string; state: string }
) {
  const [conn] = await db
    .select()
    .from(bankConnections)
    .where(and(eq(bankConnections.id, input.state), eq(bankConnections.userId, userId)))
    .limit(1);
  if (!conn) {
    throw new Error("Unknown bank connection state");
  }

  const session = await enableBankingFetch<{
    session_id: string;
    accounts?: Array<{
      uid: string;
      account_id?: { iban?: string };
      name?: string;
      currency?: string;
    }>;
  }>("/sessions", {
    method: "POST",
    body: JSON.stringify({ code: input.code }),
  });

  const now = new Date().toISOString();
  await db.update(bankConnections)
    .set({
      sessionId: session.session_id,
      status: "ACTIVE",
      lastSyncedAt: now,
      errorMessage: null,
      updatedAt: now,
    })
    .where(eq(bankConnections.id, conn.id));

  for (const acc of session.accounts ?? []) {
    const [existing] = await db
      .select()
      .from(bankAccounts)
      .where(and(eq(bankAccounts.userId, userId), eq(bankAccounts.externalAccountUid, acc.uid)))
      .limit(1);

    if (!existing) {
      await db.insert(bankAccounts)
        .values({
          id: `bank-acc-${crypto.randomUUID()}`,
          userId,
          connectionId: conn.id,
          externalAccountUid: acc.uid,
          name: acc.name || `${conn.aspspName} Account`,
          institution: conn.aspspName,
          iban: acc.account_id?.iban ?? null,
          currency: acc.currency ?? "EUR",
          accountType: "CHECKING",
          balanceEur: 0,
          isSynced: true,
          lastSyncedAt: now,
          createdAt: now,
          updatedAt: now,
        });
    }
  }

  return syncEnableBankingConnection(db, userId, conn.id);
}

export async function syncEnableBankingConnection(
  db: PlatformDb,
  userId: string,
  connectionId: string
) {
  const [conn] = await db
    .select()
    .from(bankConnections)
    .where(and(eq(bankConnections.id, connectionId), eq(bankConnections.userId, userId)))
    .limit(1);
  if (!conn) throw new Error("Connection not found");

  const linkedAccounts = await db
    .select()
    .from(bankAccounts)
    .where(and(eq(bankAccounts.connectionId, connectionId), eq(bankAccounts.userId, userId)));

  let syncedTxCount = 0;
  const now = new Date().toISOString();

  for (const acc of linkedAccounts) {
    if (!acc.externalAccountUid) continue;

    const balances = await enableBankingFetch<{
      balances?: Array<{
        balance_amount?: { amount?: string; currency?: string };
        balance_type?: string;
      }>;
    }>(`/accounts/${encodeURIComponent(acc.externalAccountUid)}/balances`);

    const primaryBal =
      balances.balances?.find((b) => b.balance_type === "CLBD") ??
      balances.balances?.[0];
    const parsedBalance = Number(primaryBal?.balance_amount?.amount ?? NaN);
    if (Number.isFinite(parsedBalance)) {
      await db.update(bankAccounts)
        .set({
          balanceEur: parsedBalance,
          lastSyncedAt: now,
          updatedAt: now,
        })
        .where(eq(bankAccounts.id, acc.id));
    }

    const txRes = await enableBankingFetch<{
      transactions?: Array<{
        entry_reference?: string;
        booking_date?: string;
        transaction_amount?: { amount?: string; currency?: string };
        credit_debit_indicator?: "CRDT" | "DBIT";
        remittance_information?: string[];
        creditor?: { name?: string };
        debtor?: { name?: string };
      }>;
    }>(`/accounts/${encodeURIComponent(acc.externalAccountUid)}/transactions`);

    for (const tx of txRes.transactions ?? []) {
      const extId = tx.entry_reference;
      if (!extId || !tx.booking_date) continue;
      const rawAmt = Math.abs(Number(tx.transaction_amount?.amount ?? 0));
      if (!Number.isFinite(rawAmt) || rawAmt === 0) continue;

      const isCredit = tx.credit_debit_indicator === "CRDT";
      const amountEur = isCredit ? rawAmt : -rawAmt;
      const kind = isCredit ? "INCOME" : "EXPENSE";
      const merchant =
        (isCredit ? tx.debtor?.name : tx.creditor?.name) ||
        tx.remittance_information?.[0] ||
        "Bank transaction";

      const inserted = await db
        .insert(bankTransactions)
        .values({
          id: `btx-${crypto.randomUUID()}`,
          bankAccountId: acc.id,
          categoryId: null,
          externalId: extId,
          date: tx.booking_date,
          description: tx.remittance_information?.join(" ") || merchant,
          merchantName: merchant,
          amountEur,
          kind,
          source: "ENABLE_BANKING",
          createdAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: bankTransactions.id });

      if (inserted.length > 0) syncedTxCount++;
    }
  }

  await db.update(bankConnections)
    .set({ lastSyncedAt: now, updatedAt: now })
    .where(eq(bankConnections.id, connectionId));

  return { connectionId, accountsSynced: linkedAccounts.length, syncedTxCount };
}
