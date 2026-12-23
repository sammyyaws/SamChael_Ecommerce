import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    env: { NEXT_PUBLIC_CURRENCY: "USD", NEXT_PUBLIC_LOCALE: "en-US" },
  },
});
