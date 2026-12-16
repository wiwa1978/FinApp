export const dynamic = "force-dynamic";

export function GET() {
  const fullCommit = process.env.GIT_SHA || process.env.SOURCE_COMMIT || "local";
  return Response.json({
    app: "singletenant-hono",
    service: "admin",
    version: process.env.APP_VERSION || "dev",
    commit: fullCommit === "local" ? "local" : fullCommit.slice(0, 12),
    fullCommit,
    builtAt: process.env.BUILT_AT || null,
    environment: process.env.APP_ENV || process.env.NODE_ENV || "development",
  });
}
