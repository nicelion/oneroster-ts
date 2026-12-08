import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/browser.ts", "src/cli.ts"],
  clean: true,
  dts: true,
  format: ["esm", "cjs"],
  minify: false,
  shims: true,
  splitting: false,
  sourcemap: true,
  target: "node20"
});
