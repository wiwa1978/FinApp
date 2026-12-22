"use client";

import React from "react";
import { EyeOff, Globe } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function FinappDisplayPreferencesCard() {
  const { locale, setLocale, hideAmounts, setHideAmounts, messages } = useApp();
  const isNl = locale === "nl";

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {isNl ? "Taal & privacyweergave" : "Language & privacy display"}
        </CardTitle>
        <CardDescription>
          {isNl
            ? "Kies je voorkeurstaal en verberg bedragen in euro wanneer je je scherm deelt."
            : "Choose your preferred language and hide euro amounts when sharing your screen."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <label
            htmlFor="finapp-preferred-language"
            className="flex items-center gap-2 text-sm font-medium"
          >
            <Globe className="h-4 w-4 text-muted-foreground" />
            <span>{messages.shell.languageLabel}</span>
          </label>
          <select
            id="finapp-preferred-language"
            value={locale}
            onChange={(e) => setLocale(e.target.value as "nl" | "en")}
            className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="nl">Nederlands</option>
            <option value="en">English</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg border p-3.5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <EyeOff className="h-4 w-4 text-muted-foreground" />
              <span>{messages.shell.privacySettingLabel}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {messages.shell.privacySettingHint}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hideAmounts}
            aria-label={messages.shell.privacySettingLabel}
            onClick={() => setHideAmounts(!hideAmounts)}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              hideAmounts ? "bg-primary" : "bg-muted"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-background shadow-xs transition-transform ${
                hideAmounts ? "translate-x-4" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
