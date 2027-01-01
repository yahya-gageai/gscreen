import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { getLocalTestDatabaseUrl } from "./test-database-url";

async function main() {
  const databaseUrl = getLocalTestDatabaseUrl();
  const prismaCli = resolve(process.cwd(), "node_modules/prisma/build/index.js");
  const result = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Test database migration failed with exit code ${result.status ?? "unknown"}.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
