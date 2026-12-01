import { defineConfig } from "vitest/config";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Tests may read keys from .env.local (e.g. OPENROUTER_API_KEY for READER_LIVE), but must NEVER reach the live database or
// send real email: DATABASE_URL / Supabase / EMAIL_PROVIDER are removed again here and in tests/setup-env.ts.
// The Postgres tests run only against a separate TEST_DATABASE_URL, never the live one.
const local = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {};
if (existsSync(".env.local")) process.loadEnvFile?.(".env.local");
const liveDb = [local.DATABASE_URL, process.env.DATABASE_URL].filter(Boolean);
for (const k of ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "EMAIL_PROVIDER"]) delete process.env[k];
const testDb = process.env.TEST_DATABASE_URL;
if (testDb && liveDb.includes(testDb)) throw new Error("TEST_DATABASE_URL is the live database. Refusing to run tests against it.");

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } }, // tsconfig keeps jsx "preserve" for Next.js; tests that render pages need it compiled
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup-env.ts"],
    exclude: [...(process.env.TC === "1" ? [] : ["tests/tc/**"]), ...(process.env.PERF === "1" ? [] : ["tests/**/*.perf.test.ts"]), ...(process.env.READER_LIVE === "1" ? [] : ["tests/**/*.live.test.ts"]), ...(testDb ? [] : ["tests/**/*.pg.test.ts"])],
  },
});
