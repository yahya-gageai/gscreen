import { loadEnvConfig } from "@next/env";

export function getLocalTestDatabaseUrl(): string {
  loadEnvConfig(process.cwd());

  if (
    process.env.NODE_ENV === "production" ||
    process.env.RENDER ||
    process.env.RENDER_SERVICE_ID ||
    process.env.VERCEL
  ) {
    throw new Error("Automated tests are disabled in production and hosted environments.");
  }

  const rawDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!rawDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL is required; tests never fall back to DATABASE_URL.");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(rawDatabaseUrl);
  } catch {
    throw new Error("TEST_DATABASE_URL is invalid.");
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
  if (
    !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
    !localHosts.has(databaseUrl.hostname) ||
    databaseUrl.port !== "5432" ||
    databaseName !== "gscreen_test" ||
    decodeURIComponent(databaseUrl.username) !== "gscreen"
  ) {
    throw new Error("Tests require the local gscreen_test database on port 5432.");
  }

  return rawDatabaseUrl;
}
