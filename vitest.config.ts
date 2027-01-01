import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { getLocalTestDatabaseUrl } from "./scripts/test-database-url";

process.env.DATABASE_URL = getLocalTestDatabaseUrl();

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    testTimeout: 20_000,
  },
});
