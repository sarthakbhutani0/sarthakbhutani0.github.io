import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { resolve: { tsconfigPaths: true }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      // Needs the local database, and resets it: npm run db
      { test: { name: "db", include: ["tests/db/**/*.test.ts"], fileParallelism: false, testTimeout: 20_000, hookTimeout: 60_000 } },
    ],
  },
});
