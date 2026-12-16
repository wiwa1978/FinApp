"use client";

import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { COLOR_THEMES, type ColorThemeId } from "@product/contracts";

interface AppearanceThemePickerProps {
  isNl: boolean;
  theme: "light" | "dark" | "system";
  resolvedTheme: "light" | "dark";
  colorTheme: ColorThemeId;
  setTheme: (theme: "light" | "dark" | "system") => void;
  setColorTheme: (id: ColorThemeId) => void;
  labels: {
    themeLabel: string;
    themeLight: string;
    themeDark: string;
    themeSystem: string;
  };
}

export function AppearanceThemePicker({
  isNl,
  theme,
  resolvedTheme,
  colorTheme,
  setTheme,
  setColorTheme,
  labels,
}: AppearanceThemePickerProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
            {isNl ? "Kleurthema · 20 thema's" : "Color theme · 20 themes"}
          </div>
          <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
            {isNl
              ? "Elk thema bevat een zorgvuldig gekozen Donker en Licht palet."
              : "Every theme includes curated Dark and Light palettes."}
          </div>
        </div>

        {/* Light / Dark / System Segmented Control */}
        <div
          role="radiogroup"
          aria-label={labels.themeLabel}
          className="inline-flex items-center rounded-full border p-0.5 text-xs"
          style={{
            backgroundColor: "var(--app-surface-alt)",
            borderColor: "var(--app-border)",
          }}
        >
          {(
            [
              { id: "light", icon: Sun, label: labels.themeLight },
              { id: "dark", icon: Moon, label: labels.themeDark },
              { id: "system", icon: Monitor, label: labels.themeSystem },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const selected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(opt.id)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition"
                style={
                  selected
                    ? {
                        backgroundColor: "var(--app-surface-elevated)",
                        color: "var(--app-text)",
                      }
                    : { color: "var(--app-text-muted)" }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 20-Theme Preview Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COLOR_THEMES.map((t) => {
          const p = t[resolvedTheme];
          const isSelected = colorTheme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setColorTheme(t.id)}
              className="group relative flex flex-col rounded-xl border p-2.5 text-left transition"
              style={{
                backgroundColor: p.surface,
                borderColor: isSelected ? p.accent : p.border,
                boxShadow: isSelected ? `0 0 0 1px ${p.accent}` : undefined,
              }}
            >
              {/* Mini dashboard preview */}
              <div
                className="flex h-14 w-full gap-1.5 rounded-lg p-2"
                style={{ backgroundColor: p.bg }}
              >
                <div
                  className="flex w-7 flex-col gap-1 rounded p-1"
                  style={{ backgroundColor: p.surfaceAlt }}
                >
                  <span
                    className="h-1 w-full rounded-full"
                    style={{ backgroundColor: p.accent }}
                  />
                  <span
                    className="h-1 w-3/4 rounded-full opacity-40"
                    style={{ backgroundColor: p.textMuted }}
                  />
                  <span
                    className="h-1 w-2/3 rounded-full opacity-40"
                    style={{ backgroundColor: p.textMuted }}
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between">
                  <span
                    className="h-1.5 w-2/3 rounded-full"
                    style={{ backgroundColor: p.text }}
                  />
                  <div className="grid grid-cols-3 gap-1">
                    <span
                      className="h-4 rounded"
                      style={{ backgroundColor: p.chart1 }}
                    />
                    <span
                      className="h-4 rounded"
                      style={{ backgroundColor: p.chart2 }}
                    />
                    <span
                      className="h-4 rounded"
                      style={{ backgroundColor: p.chart3 }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between px-0.5">
                <span
                  className="truncate text-xs font-medium"
                  style={{ color: p.text }}
                >
                  {t.name}
                </span>
                {isSelected && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: p.accent }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
