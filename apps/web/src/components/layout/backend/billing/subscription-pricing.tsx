"use client";

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useSubscriptionBilling } from "@/app/[locale]/(backend)/billing/subscription-client-wrapper";

export function SubscriptionPricing({ currentPlanKey = null }: { currentPlanKey?: string | null }) {
  const { handleSelectPlan, plans } = useSubscriptionBilling();
  const t = useTranslations("billing.subscription");
  const locale = useLocale();
  const isNl = locale === "nl";

  if (plans.length === 0) {
    return <p className="text-muted-foreground">{t("noPlansAvailable")}</p>;
  }

  const showFreeCard = plans.length === 1;
  const freePrice = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: plans[0]!.currency,
  }).format(0);
  const isFreeCurrent = currentPlanKey === null;

  return (
    <div className={cn("grid gap-6", plans.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
      {showFreeCard && (
        <Card
          className={cn(
            "relative flex flex-col",
            isFreeCurrent && "border-emerald-500/60 ring-1 ring-emerald-500/40 shadow-md"
          )}
        >
          {isFreeCurrent ? (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white">
                {t("currentPlan")}
              </span>
            </div>
          ) : null}
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Free</CardTitle>
            <CardDescription>
              {isNl ? "Basisoverzicht van je portefeuille" : "Base portfolio overview"}
            </CardDescription>
            <div className="mt-4">
              <span className="text-4xl font-bold">{freePrice}</span>
              <span className="text-muted-foreground">/{plans[0]!.interval}</span>
            </div>
          </CardHeader>
          <CardContent className="flex-1">
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <Check className="h-5 w-5 shrink-0 text-primary" />
                <span className="text-sm text-muted-foreground">
                  {isNl ? "Portefeuille-overzicht & netto vermogen" : "Portfolio overview & net worth"}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="h-5 w-5 shrink-0 text-primary" />
                <span className="text-sm text-muted-foreground">
                  {isNl ? "Handmatige back-up & export" : "Manual backup & export"}
                </span>
              </li>
            </ul>
          </CardContent>
          <CardFooter>
            <Button className="w-full" variant="secondary" disabled>
              {isFreeCurrent ? t("currentPlan") : "Free"}
            </Button>
          </CardFooter>
        </Card>
      )}
      {plans.map((plan) => {
        const isCurrent = currentPlanKey?.toLowerCase() === plan.key.toLowerCase();
        const isPopular = "popular" in plan && plan.popular;
        const price = new Intl.NumberFormat(locale, { style: "currency", currency: plan.currency }).format(plan.price / 100);

        return (
          <Card
            key={plan.key}
            className={cn(
              "relative flex flex-col",
              isCurrent
                ? "border-emerald-500/60 ring-1 ring-emerald-500/40 shadow-md"
                : isPopular && "border-primary shadow-lg"
            )}
          >
            {isCurrent ? (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white">
                  {t("currentPlan")}
                </span>
              </div>
            ) : isPopular ? (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                  {t("mostPopular")}
                </span>
              </div>
            ) : null}
            <CardHeader className="text-center">
              <CardTitle className="text-xl capitalize">{plan.key}</CardTitle>
              <CardDescription>{t("planDescription", { interval: plan.interval })}</CardDescription>
              <div className="mt-4">
                <span className="text-4xl font-bold">{price}</span>
                <span className="text-muted-foreground">/{plan.interval}</span>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              <ul className="space-y-3">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="h-5 w-5 shrink-0 text-primary" />
                    <span className="text-sm text-muted-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button
                className="w-full"
                variant={isCurrent ? "secondary" : "default"}
                disabled={isCurrent}
                onClick={() => void handleSelectPlan(plan.key)}
              >
                {isCurrent ? t("currentPlan") : t("choosePlan", { plan: plan.key })}
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
