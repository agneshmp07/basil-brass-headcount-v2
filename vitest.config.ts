import { defineConfig } from "vitest/config";
import path from "node:path";
import { existsSync } from "node:fs";
if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile?.(".env.local");
const hasDb = !!process.env.DATABASE_URL;
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: { include: ["tests/**/*.test.ts"], exclude: [...(process.env.PERF === "1" ? [] : ["tests/**/*.perf.test.ts"]), ...(process.env.READER_LIVE === "1" ? [] : ["tests/**/*.live.test.ts"]), ...(hasDb ? [] : ["tests/**/*.pg.test.ts"])] },
});
