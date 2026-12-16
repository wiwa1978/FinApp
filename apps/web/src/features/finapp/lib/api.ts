const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787").replace(/\/+$/, "");

export function finappApiUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  const cleanPath = path.startsWith("/api/") ? path.slice(4) : path;
  const suffix = cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`;
  return `${API_BASE_URL}/api/v1/finapp${suffix}`;
}

export function finappFetch(input: string, init?: RequestInit): Promise<Response> {
  const url = input.startsWith("/api/") ? finappApiUrl(input) : input;
  return fetch(url, {
    ...init,
    credentials: "include",
  });
}

const FINAPP_ROUTE_PREFIXES = [
  "/beleggingen",
  "/import",
  "/belastingen",
  "/simuleren",
  "/analyse",
  "/dividend",
  "/markten",
  "/screener",
  "/etf-screener",
  "/volglijst",
  "/leren",
  "/settings",
  "/portfolio",
  "/bank",
];

export function finappHref(path: string): string {
  if (path === "/") return "/dashboard";
  if (FINAPP_ROUTE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`))) {
    return `/extensions${path}`;
  }
  return path;
}
