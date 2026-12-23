import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const config: any = {
  include: ["tests/unit/**/*.test.ts"],
  exclude: ["e2e/**", "tests/e2e/**", "**/node_modules/**"],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url))
    }
  }
};

export default defineConfig(config);
