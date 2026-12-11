import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Emits sw.js with the exact list of files this build produced, so the app works offline after one visit. */
function serviceWorker(): Plugin {
  return {
    name: "tm-service-worker",
    apply: "build",
    generateBundle(_, bundle) {
      const publicDir = fileURLToPath(new URL("./public", import.meta.url));
      const walk = (dir: string, prefix = ""): string[] => readdirSync(dir, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`, `${prefix}${e.name}/`) : [`${prefix}${e.name}`]));
      const files = ["./", ...Object.keys(bundle), ...walk(publicDir)]
        .filter((f) => f !== "sw.js" && !f.endsWith(".map"))
        .map((f) => (f === "./" ? f : `./${f}`));
      const version = createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 12);
      const template = readFileSync(fileURLToPath(new URL("./sw/sw.template.js", import.meta.url)), "utf8");
      this.emitFile({ type: "asset", fileName: "sw.js", source: template.replace("__VERSION__", version).replace("__PRECACHE__", JSON.stringify(files, null, 0)) });
    },
  };
}

// base "./" makes the build work from any folder or sub-path (GitHub Pages, a shared host, a NAS…).
export default defineConfig({
  base: "./",
  plugins: [react(), serviceWorker()],
  build: { target: "es2022", sourcemap: false },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
