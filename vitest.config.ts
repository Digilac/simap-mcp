import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Not the default `**/*.test.ts`, which also finds nested agent worktrees.
    include: ["tests/**/*.test.ts"],
    // Live tests need the network: `npm run test:live` (vitest.live.config.ts).
    exclude: ["tests/live/**"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text", "html"],
      // Floor, not target: a little under the measured values (99.7 / 97.5 /
      // 99.1 / 100), so a real drop fails while a small difference between
      // Node versions does not. Raise them when coverage rises.
      thresholds: { statements: 97, branches: 95, functions: 97, lines: 97 },
    },
  },
});
