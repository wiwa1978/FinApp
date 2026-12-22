import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Check,
  Landmark,
  Layers,
  ReceiptText,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const featureIcons = [
  Scale,
  Sparkles,
  Layers,
  ReceiptText,
  Landmark,
  Calculator,
];

const brokers = ["DEGIRO", "Bolero", "Saxo", "IBKR", "PSD2"];

type FeatureItem = { title: string; body: string };
type PlanItem = {
  name: string;
  price: string;
  description: string;
  popular?: boolean;
  features: string[];
};

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("landing");
  const features = t.raw("features") as FeatureItem[];
  const tickerItems = t.raw("ticker") as string[];
  const plans = t.raw("plans") as PlanItem[];

  return (
    <main className="overflow-x-hidden">
      {/* Hero Section: Asymmetric Split */}
      <section className="relative pt-28 pb-16 sm:pt-36 sm:pb-24">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[44rem] bg-[radial-gradient(60%_50%_at_70%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.035] dark:opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse 80% 60% at 50% 10%, black 30%, transparent 100%)",
          }}
        />

        <div className="mx-auto max-w-7xl px-6">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Editorial Financial Pitch */}
            <div className="flex flex-col items-start text-left lg:col-span-5 landing-reveal">
              <Badge
                variant="secondary"
                className="gap-2 rounded-full border border-primary/20 bg-primary/8 px-3.5 py-1 text-xs font-medium text-primary"
              >
                <ShieldCheck className="size-3.5" />
                {t("badge")}
              </Badge>

              <h1 className="mt-6 text-balance text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
                {t("title")}
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {t("subtitle")}
              </p>

              <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Button asChild size="lg" className="rounded-full px-7 shadow-sm">
                  <Link href="/signup">
                    {t("primary")}
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full border-border/90 bg-background/80 px-7"
                >
                  <Link href="/login">{t("secondary")}</Link>
                </Button>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-border/70 pt-6">
                {brokers.map((broker) => (
                  <span
                    key={broker}
                    className="rounded-md border border-border/70 bg-card/80 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground"
                  >
                    {broker}
                  </span>
                ))}
              </div>
            </div>

            {/* Right Column: Belgian Tax & Wealth Ledger Preview */}
            <div className="lg:col-span-7 landing-reveal">
              <div className="relative rounded-2xl border border-border/90 bg-card/95 p-4 shadow-[0_24px_64px_-24px_rgba(11,18,16,0.18)] backdrop-blur-md sm:p-6 dark:shadow-[0_24px_64px_-24px_rgba(0,0,0,0.6)]">
                {/* Window Chrome */}
                <div className="flex items-center justify-between border-b border-border/70 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex size-2 rounded-full bg-primary" />
                    <span className="text-xs font-bold tracking-tight">
                      finapp<span className="text-primary">.</span>
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-muted-foreground">
                    {t("preview.label")}
                  </span>
                </div>

                {/* Primary Net Worth + Equity Curve */}
                <div className="mt-4 rounded-xl border border-border/70 bg-background/80 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-medium text-muted-foreground">
                        {t("preview.netWorth")}
                      </span>
                      <div className="mt-1.5 flex items-baseline gap-2.5">
                        <span className="font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                          €148,920
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/12 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary">
                          <TrendingUp className="size-3" />
                          {t("preview.netWorthDelta")}
                        </span>
                      </div>
                    </div>

                    {/* Crisp SVG Equity Curve */}
                    <svg
                      viewBox="0 0 180 48"
                      className="h-12 w-36 shrink-0 text-primary sm:w-44"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
                          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 2 40 C 24 38, 36 30, 56 32 C 74 34, 86 22, 106 20 C 126 18, 140 10, 178 4 L 178 48 L 2 48 Z"
                        fill="url(#equityFill)"
                      />
                      <path
                        d="M 2 40 C 24 38, 36 30, 56 32 C 74 34, 86 22, 106 20 C 126 18, 140 10, 178 4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Secondary Tax KPIs */}
                <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-border/70 bg-background/80 p-4">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{t("preview.cgtDue")}</span>
                      <Scale className="size-3.5 text-primary" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-bold tracking-tight tabular-nums">
                      {t("preview.cgtDueValue")}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t("preview.cgtNote")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/80 p-4">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{t("preview.dividendRecovery")}</span>
                      <ReceiptText className="size-3.5 text-primary" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-primary tabular-nums">
                      {t("preview.dividendRecoveryValue")}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      30% RV · €859 max
                    </p>
                  </div>
                </div>

                {/* Exemption Progress + Harvesting Banner */}
                <div className="mt-3.5 grid gap-3.5 sm:grid-cols-5">
                  <div className="rounded-xl border border-border/70 bg-background/80 p-4 sm:col-span-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">
                        {t("preview.exemptionLabel")}
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {t("preview.exemptionValue")}
                      </span>
                    </div>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-[42.5%] rounded-full bg-primary" />
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {t("preview.exemptionRemaining")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-primary/25 bg-primary/8 p-4 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Sparkles className="size-3.5 shrink-0" />
                      <span>{t("preview.harvestTipTitle")}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {t("preview.harvestTipBody")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ticker Strip */}
      <section className="border-y border-border/80 bg-muted/35 py-3.5">
        <div className="overflow-hidden">
          <div className="animate-ticker flex w-max items-center gap-8 whitespace-nowrap font-mono text-xs font-medium text-muted-foreground">
            {[...tickerItems, ...tickerItems].map((item, idx) => (
              <span key={`${item}-${idx}`} className="flex items-center gap-3">
                <span className="size-1.5 rounded-full bg-primary" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Features Bento Grid */}
      <section className="mx-auto max-w-7xl px-6 py-20 sm:py-24">
        <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-8 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-primary">
              {t("featuresEyebrow")}
            </p>
            <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
              {t("featuresTitle")}
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
            {t("featuresSubtitle")}
          </p>
        </div>

        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
          {features.map((feature, index) => {
            const Icon = featureIcons[index] ?? ShieldCheck;
            const isLead = index < 2;
            return (
              <li
                key={feature.title}
                className={cn(
                  "group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 transition-colors hover:border-primary/40",
                  isLead ? "lg:col-span-6" : "lg:col-span-3"
                )}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-5" />
                    </span>
                    {isLead && (
                      <ArrowUpRight className="size-4 text-muted-foreground/50 transition-colors group-hover:text-primary" />
                    )}
                  </div>
                  <h3 className="mt-5 text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {feature.body}
                  </p>
                </div>

                {index === 0 && (
                  <div className="mt-6 grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-muted/40 p-3 font-mono text-[11px]">
                    <div>
                      <div className="text-muted-foreground">Snapshot</div>
                      <div className="mt-0.5 font-semibold text-foreground">31/12/2025</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Exemption</div>
                      <div className="mt-0.5 font-semibold text-primary">€10,000/yr</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Rate</div>
                      <div className="mt-0.5 font-semibold text-foreground">10.0% CGT</div>
                    </div>
                  </div>
                )}

                {index === 1 && (
                  <div className="mt-6 flex items-center justify-between rounded-xl border border-primary/20 bg-primary/6 px-3.5 py-2.5 font-mono text-xs">
                    <span className="text-muted-foreground">Pre-trade delta</span>
                    <span className="font-semibold text-primary">-€1,180 → €118 saved</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 3-Tier SaaS Pricing */}
      <section className="border-t border-border/80 bg-muted/25 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-primary">
                {t("pricingEyebrow")}
              </p>
              <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
                {t("pricingTitle")}
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t("pricingSubtitle")}
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {plans.map((plan) => (
              <div
                key={plan.name}
                className={cn(
                  "relative flex flex-col rounded-2xl border border-border/85 bg-card p-6 sm:p-7",
                  plan.popular &&
                    "border-primary/60 shadow-[0_20px_50px_-24px_rgba(11,110,79,0.25)] ring-1 ring-primary/20"
                )}
              >
                {plan.popular && (
                  <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-medium text-primary-foreground">
                    {t("popularBadge")}
                  </span>
                )}
                <div>
                  <h3 className="text-lg font-semibold">{plan.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {plan.description}
                  </p>
                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="font-mono text-4xl font-bold tracking-tight tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {t("perMonth")}
                    </span>
                  </div>
                </div>

                <ul className="mt-6 flex-1 space-y-2.5 border-t border-border/70 pt-5">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-sm text-muted-foreground"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  asChild
                  className="mt-7 w-full rounded-full"
                  variant={plan.popular ? "default" : "outline"}
                >
                  <Link href="/signup">{t("choosePlan")}</Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA: Dark Financial Vault */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-[#0B1210] px-6 py-14 text-center text-white sm:px-12 sm:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_65%_at_50%_0%,rgba(34,197,139,0.22),transparent)]"
          />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-balance text-2xl font-bold tracking-tight sm:text-4xl">
              {t("ctaTitle")}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm text-emerald-100/75 sm:text-base">
              {t("ctaBody")}
            </p>
            <Button
              asChild
              size="lg"
              className="mt-8 rounded-full bg-emerald-500 px-8 text-emerald-950 hover:bg-emerald-400"
            >
              <Link href="/signup">
                {t("ctaButton")}
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
