import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: { include: ["tests/**/*.test.ts"], exclude: process.env.READER_LIVE === "1" ? [] : ["tests/**/*.live.test.ts"] },
});
