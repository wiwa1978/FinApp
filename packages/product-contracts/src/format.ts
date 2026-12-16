export interface FormatEurOptions {
  signed?: boolean;
  decimals?: number;
}

export function formatEur(amount: number, options: FormatEurOptions = {}): string {
  const { signed = false, decimals = 2 } = options;
  const normalized = Object.is(amount, -0) ? 0 : amount;
  const abs = Math.abs(normalized);
  const formatted = new Intl.NumberFormat("en-IE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);

  if (normalized < 0) {
    return `-€${formatted}`;
  }
  if (signed && normalized > 0) {
    return `+€${formatted}`;
  }
  return `€${formatted}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseDateParts(value: string | Date): {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
} {
  if (value instanceof Date) {
    return {
      year: value.getFullYear(),
      month: value.getMonth() + 1,
      day: value.getDate(),
      hours: value.getHours(),
      minutes: value.getMinutes(),
    };
  }

  // Parse ISO date-only ("YYYY-MM-DD") or ISO datetime ("YYYY-MM-DDTHH:mm[:ss]")
  const isoMatch = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/
  );
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
      hours: isoMatch[4] ? Number(isoMatch[4]) : 0,
      minutes: isoMatch[5] ? Number(isoMatch[5]) : 0,
    };
  }

  const parsed = new Date(value);
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
    hours: parsed.getHours(),
    minutes: parsed.getMinutes(),
  };
}

export function formatDate(value: string | Date): string {
  const { year, month, day } = parseDateParts(value);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

export function formatDateTime(value: string | Date): string {
  const { year, month, day, hours, minutes } = parseDateParts(value);
  return `${pad2(day)}/${pad2(month)}/${year} ${pad2(hours)}:${pad2(minutes)}`;
}

export function formatPercent(ratio: number, decimals = 2): string {
  return `${(ratio * 100).toFixed(decimals)}%`;
}

const SHORT_MONTHS: Record<"nl" | "en", readonly string[]> = {
  nl: ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Returns the localized 3-letter month name for a 1-based month index (1..12).
 */
export function formatMonthShort(
  month1Based: number,
  locale: "nl" | "en" = "nl"
): string {
  const list = SHORT_MONTHS[locale] ?? SHORT_MONTHS.nl;
  return list[month1Based - 1] ?? String(month1Based);
}

/**
 * Picks the first ISO date ("YYYY-MM-DD") for each distinct YYYY-MM bucket in a
 * sorted series so Recharts places exactly one tick per month along the axis.
 * Returns undefined if the input does not contain ISO dates.
 */
export function buildMonthAxisTicks(dates: string[]): string[] | undefined {
  const ticks: string[] = [];
  let lastMonthKey: string | null = null;
  for (const d of dates) {
    const match = d.match(ISO_DATE_RE);
    if (!match) return undefined;
    const monthKey = `${match[1]}-${match[2]}`;
    if (monthKey !== lastMonthKey) {
      ticks.push(d);
      lastMonthKey = monthKey;
    }
  }
  return ticks.length > 0 ? ticks : undefined;
}

/**
 * Formats an ISO date ("YYYY-MM-DD") for a chart horizontal axis in the active
 * locale. Uses localized month names (Jan, Feb, Mrt/Mar, ...) for multi-month
 * timeframes (YTD, 1J, ALL), appending 'YY when spanning more than 13 months,
 * and "d MMM" for short timeframes (1D, 1W, 1M).
 */
export function formatChartAxisDate(
  value: string,
  locale: "nl" | "en" = "nl",
  options?: {
    timeframe?: "1D" | "1W" | "1M" | "1J" | "YTD" | "ALL";
    spansMultipleYears?: boolean;
  }
): string {
  const match = value.match(ISO_DATE_RE);
  if (!match) return value;

  const year = match[1]!;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthLabel = formatMonthShort(month, locale);

  const tf = options?.timeframe;
  if (tf === "1D" || tf === "1W" || tf === "1M") {
    return `${day} ${monthLabel}`;
  }

  if (options?.spansMultipleYears) {
    return `${monthLabel} '${year.slice(2)}`;
  }

  return monthLabel;
}

/**
 * Formats an ISO date ("YYYY-MM-DD") for chart tooltips in the active locale,
 * e.g. "15 Mrt 2026" (nl) or "15 Mar 2026" (en).
 */
export function formatChartTooltipDate(
  value: string,
  locale: "nl" | "en" = "nl"
): string {
  const match = value.match(ISO_DATE_RE);
  if (!match) return value;

  const year = match[1]!;
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${day} ${formatMonthShort(month, locale)} ${year}`;
}

const WEEKDAYS: Record<"nl" | "en", readonly string[]> = {
  nl: ["Zondag", "Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

/**
 * Formats an ISO date ("YYYY-MM-DD") with its localized weekday for chart tooltips,
 * e.g. "25 Nov 2026 (Woensdag)" (nl) or "25 Nov 2026 (Wednesday)" (en).
 */
export function formatChartTooltipDateWithWeekday(
  value: string,
  locale: "nl" | "en" = "nl"
): string {
  const match = value.match(ISO_DATE_RE);
  if (!match) return value;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const weekdayIdx = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const weekday = (WEEKDAYS[locale] ?? WEEKDAYS.nl)[weekdayIdx] ?? "";
  return `${day} ${formatMonthShort(month, locale)} ${year} (${weekday})`;
}
