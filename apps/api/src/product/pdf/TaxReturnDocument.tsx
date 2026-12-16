import React from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import type {
  CostBasisType,
  TaxpayerRealizedSale,
  TaxpayerYearSummary,
} from "@product/core";
import { formatDate, formatEur, formatPercent } from "@product/contracts";

export interface TaxReturnPdfData {
  taxpayerName: string;
  taxpayerId: string;
  taxYear: number;
  generatedAt: string;
  summary: TaxpayerYearSummary;
  accountNames: Record<string, string>;
  instrumentNames: Record<string, string>;
  disclaimer: string;
  dividendDossier?: {
    grossEur: number;
    foreignWithholdingEur: number;
    belgianRvEur: number;
    reclaimableRvEur: number;
    foreignUnwithheldRvDueEur: number;
  };
  tobDossier?: {
    totalTobPaidAllAccountsEur: number;
    totalWithheldByBrokersEur: number;
    totalSelfDeclareDueEur: number;
  };
  auditNotices?: string[];
}

const styles = StyleSheet.create({
  page: {
    padding: 28,
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 1.5,
    borderBottomColor: "#0f172a",
    paddingBottom: 10,
    marginBottom: 14,
  },
  title: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  subtitle: {
    fontSize: 9,
    color: "#475569",
    marginTop: 3,
  },
  metaBlock: {
    alignItems: "flex-end",
  },
  metaRow: {
    fontSize: 8.5,
    color: "#334155",
    marginBottom: 2,
  },
  metaStrong: {
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  sectionTitle: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginBottom: 6,
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 14,
  },
  kpiCard: {
    width: "24%",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    padding: 7,
    backgroundColor: "#f8fafc",
  },
  kpiCardHighlight: {
    width: "24%",
    borderWidth: 1,
    borderColor: "#0f766e",
    borderRadius: 4,
    padding: 7,
    backgroundColor: "#f0fdfa",
  },
  kpiLabel: {
    fontSize: 7.5,
    color: "#475569",
    marginBottom: 3,
  },
  kpiValue: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  kpiDetail: {
    fontSize: 6.8,
    color: "#64748b",
    marginTop: 3,
  },
  table: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 3,
    marginBottom: 14,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#e2e8f0",
    borderBottomWidth: 1,
    borderBottomColor: "#94a3b8",
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  tableRowAlt: {
    backgroundColor: "#f8fafc",
  },
  th: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
  },
  cell: {
    fontSize: 7.5,
    color: "#0f172a",
  },
  cellMuted: {
    fontSize: 6.8,
    color: "#64748b",
    marginTop: 1.5,
  },
  colDate: { width: "9%" },
  colInstrument: { width: "17%" },
  colAccount: { width: "14%" },
  colQty: { width: "8%", textAlign: "right" },
  colProceeds: { width: "12%", textAlign: "right" },
  colBasis: { width: "19%" },
  colGain: { width: "11%", textAlign: "right" },
  colWithheld: { width: "10%", textAlign: "right" },
  emptyRow: {
    padding: 12,
    textAlign: "center",
    color: "#64748b",
    fontSize: 8.5,
  },
  disclaimerBox: {
    marginTop: "auto",
    borderWidth: 1,
    borderColor: "#f59e0b",
    backgroundColor: "#fffbeb",
    borderRadius: 4,
    padding: 8,
  },
  disclaimerTitle: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#92400e",
    marginBottom: 2,
  },
  disclaimerText: {
    fontSize: 7.5,
    color: "#78350f",
    lineHeight: 1.35,
  },
});

function formatBasisLabel(costBasisType: CostBasisType): string {
  switch (costBasisType) {
    case "SNAPSHOT_2025":
      return "Snapshot 31/12/2025";
    case "HISTORICAL_COST_EXCEPTION":
      return "Historical Cost Exception";
    case "FIFO_LOT":
      return "FIFO Lot (2026+)";
  }
}

function formatQuantity(qty: number): string {
  if (Number.isInteger(qty)) {
    return String(qty);
  }
  return qty.toFixed(4).replace(/\.?0+$/, "");
}

function SaleBasisCell({ sale }: { sale: TaxpayerRealizedSale }) {
  if (sale.lotMatches.length === 0) {
    return <Text style={styles.cell}>—</Text>;
  }

  return (
    <View>
      {sale.lotMatches.map((match, idx) => (
        <View key={`${sale.transactionId}-m-${idx}`} style={{ marginBottom: idx < sale.lotMatches.length - 1 ? 2 : 0 }}>
          <Text style={styles.cell}>
            {formatEur(match.basisUnitPriceEur)}/u · {formatBasisLabel(match.costBasisType)}
          </Text>
          <Text style={styles.cellMuted}>
            Acq. {formatDate(match.acquisitionDate)} ({formatQuantity(match.quantity * sale.ownershipShare)} u)
          </Text>
        </View>
      ))}
    </View>
  );
}

export function TaxReturnDocument({ data }: { data: TaxReturnPdfData }) {
  const {
    taxpayerName,
    taxYear,
    generatedAt,
    summary,
    accountNames,
    instrumentNames,
    disclaimer,
  } = data;

  const isRefundable = summary.netTaxPayableEur < 0;
  const netBalanceLabel = isRefundable
    ? "Net Tax Refundable"
    : "Net Tax Payable";

  return (
    <Document
      title={`Meerwaardebelasting Tax Return ${taxYear} - ${taxpayerName}`}
      author="MeerwaardeBelasting Tracker"
    >
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>
              Meerwaardebelasting — Tax Return Summary ({taxYear})
            </Text>
            <Text style={styles.subtitle}>
              Belgian Standard Regime (10% above Annual Exemption · Circulaire 2026/C/74)
            </Text>
          </View>
          <View style={styles.metaBlock}>
            <Text style={styles.metaRow}>
              Taxpayer: <Text style={styles.metaStrong}>{taxpayerName}</Text>
            </Text>
            <Text style={styles.metaRow}>
              Tax Year: <Text style={styles.metaStrong}>{taxYear}</Text>
            </Text>
            <Text style={styles.metaRow}>
              Generated: {formatDate(generatedAt)}
            </Text>
          </View>
        </View>

        {/* Summary KPIs */}
        <Text style={styles.sectionTitle}>Annual Summary (EUR)</Text>
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Realized Gains</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.realizedGainsEur)}
            </Text>
            <Text style={styles.kpiDetail}>Gross positive realizations</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Deductible Losses</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.realizedLossesEur)}
            </Text>
            <Text style={styles.kpiDetail}>Same-year offsettable losses</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Net Realized Gain</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.netRealizedGainEur, { signed: true })}
            </Text>
            <Text style={styles.kpiDetail}>Realized gains minus losses</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Exemption + Carry-Forward Used</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.exemptionUsedEur)}
            </Text>
            <Text style={styles.kpiDetail}>
              Base {formatEur(summary.baseExemptionEur)} + CF start{" "}
              {formatEur(summary.carryForwardStartEur)} · CF used{" "}
              {formatEur(summary.carryForwardUsedEur)} · Next CF{" "}
              {formatEur(summary.carryForwardEndEur)}
            </Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Taxable Capital Gain</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.taxableGainEur)}
            </Text>
            <Text style={styles.kpiDetail}>Above total Annual Exemption</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>10% Tax Due</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.taxDueEur)}
            </Text>
            <Text style={styles.kpiDetail}>Standard Regime (10%)</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Total Bank Withholding Paid</Text>
            <Text style={styles.kpiValue}>
              {formatEur(summary.taxWithheldEur)}
            </Text>
            <Text style={styles.kpiDetail}>Withheld by OPT_IN brokers</Text>
          </View>

          <View style={styles.kpiCardHighlight}>
            <Text style={styles.kpiLabel}>{netBalanceLabel}</Text>
            <Text style={styles.kpiValue}>
              {isRefundable
                ? `${formatEur(Math.abs(summary.netTaxPayableEur))} (Refund)`
                : formatEur(summary.netTaxPayableEur)}
            </Text>
            <Text style={styles.kpiDetail}>
              Tax due minus bank withholding
            </Text>
          </View>
        </View>

        {/* Itemized Realized Sales */}
        <Text style={styles.sectionTitle}>
          Itemized Realized Sales ({summary.sales.length})
        </Text>
        <View style={styles.table}>
          <View style={styles.tableHeader} fixed>
            <Text style={[styles.th, styles.colDate]}>Sale Date</Text>
            <Text style={[styles.th, styles.colInstrument]}>Instrument</Text>
            <Text style={[styles.th, styles.colAccount]}>
              Account / Tax Regime
            </Text>
            <Text style={[styles.th, styles.colQty]}>Qty</Text>
            <Text style={[styles.th, styles.colProceeds]}>
              Sale Price / Proceeds
            </Text>
            <Text style={[styles.th, styles.colBasis]}>
              Acquisition Basis &amp; Rule
            </Text>
            <Text style={[styles.th, styles.colGain]}>Realized Gain</Text>
            <Text style={[styles.th, styles.colWithheld]}>Bank Withheld</Text>
          </View>

          {summary.sales.length === 0 ? (
            <Text style={styles.emptyRow}>
              No realized sales recorded for {taxpayerName} in {taxYear}.
            </Text>
          ) : (
            summary.sales.map((sale, idx) => (
              <View
                key={`${sale.transactionId}-${idx}`}
                style={
                  idx % 2 === 1
                    ? [styles.tableRow, styles.tableRowAlt]
                    : styles.tableRow
                }
                wrap={false}
              >
                <View style={styles.colDate}>
                  <Text style={styles.cell}>{formatDate(sale.date)}</Text>
                </View>

                <View style={styles.colInstrument}>
                  <Text style={styles.cell}>
                    {instrumentNames[sale.isin] ?? sale.isin}
                  </Text>
                  <Text style={styles.cellMuted}>{sale.isin}</Text>
                </View>

                <View style={styles.colAccount}>
                  <Text style={styles.cell}>
                    {accountNames[sale.accountId] ?? sale.accountId}
                  </Text>
                  <Text style={styles.cellMuted}>{sale.taxRegime}</Text>
                </View>

                <View style={styles.colQty}>
                  <Text style={styles.cell}>
                    {formatQuantity(sale.attributedQuantity)}
                  </Text>
                  {sale.ownershipShare < 1 && (
                    <Text style={styles.cellMuted}>
                      {formatPercent(sale.ownershipShare, 0)} share
                    </Text>
                  )}
                </View>

                <View style={styles.colProceeds}>
                  <Text style={styles.cell}>
                    {formatEur(sale.attributedProceedsEur)}
                  </Text>
                  <Text style={styles.cellMuted}>
                    @ {formatEur(sale.saleUnitPriceEur)}/u
                  </Text>
                </View>

                <View style={styles.colBasis}>
                  <SaleBasisCell sale={sale} />
                </View>

                <View style={styles.colGain}>
                  <Text style={styles.cell}>
                    {formatEur(sale.attributedRealizedGainEur, { signed: true })}
                  </Text>
                </View>

                <View style={styles.colWithheld}>
                  <Text style={styles.cell}>
                    {formatEur(sale.attributedTaxWithheldEur)}
                  </Text>
                  {sale.withholdingEstimated && (
                    <Text style={styles.cellMuted}>Estimated</Text>
                  )}
                </View>
              </View>
            ))
          )}
        </View>

        {/* Unified Tax-on-Web Dossier: Dividends (Vak VII) & TOB */}
        {(data.dividendDossier || data.tobDossier) && (
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.sectionTitle}>
              Tax-on-Web Summary — Dividends (Vak VII) &amp; Stock Tax (TOB)
            </Text>
            <View style={styles.kpiGrid}>
              {data.dividendDossier && (
                <>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>Gross Dividends</Text>
                    <Text style={styles.kpiValue}>
                      {formatEur(data.dividendDossier.grossEur)}
                    </Text>
                    <Text style={styles.kpiDetail}>
                      BE RV: {formatEur(data.dividendDossier.belgianRvEur)}
                    </Text>
                  </View>
                  <View style={styles.kpiCardHighlight}>
                    <Text style={styles.kpiLabel}>
                      Reclaimable RV (Code 1437/2437)
                    </Text>
                    <Text style={styles.kpiValue}>
                      {formatEur(data.dividendDossier.reclaimableRvEur)}
                    </Text>
                    <Text style={styles.kpiDetail}>
                      Foreign RV due:{" "}
                      {formatEur(data.dividendDossier.foreignUnwithheldRvDueEur)}
                    </Text>
                  </View>
                </>
              )}
              {data.tobDossier && (
                <>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>Total TOB Paid</Text>
                    <Text style={styles.kpiValue}>
                      {formatEur(data.tobDossier.totalTobPaidAllAccountsEur)}
                    </Text>
                    <Text style={styles.kpiDetail}>
                      Withheld:{" "}
                      {formatEur(data.tobDossier.totalWithheldByBrokersEur)}
                    </Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>TOB Self-Declare Due</Text>
                    <Text style={styles.kpiValue}>
                      {formatEur(data.tobDossier.totalSelfDeclareDueEur)}
                    </Text>
                    <Text style={styles.kpiDetail}>
                      Bi-monthly MyMinfin filing
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>
        )}

        {data.auditNotices && data.auditNotices.length > 0 && (
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.sectionTitle}>Filing Audit Notices</Text>
            {data.auditNotices.map((notice, i) => (
              <Text key={i} style={styles.metaRow}>
                • {notice}
              </Text>
            ))}
          </View>
        )}

        {/* Disclaimer */}
        <View style={styles.disclaimerBox} fixed>
          <Text style={styles.disclaimerTitle}>Important Notice</Text>
          <Text style={styles.disclaimerText}>{disclaimer}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function renderTaxReturnPdfBuffer(
  data: TaxReturnPdfData
): Promise<Buffer> {
  return renderToBuffer(<TaxReturnDocument data={data} />);
}
