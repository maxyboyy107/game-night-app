import path from "path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const port = Number(process.env.PORT || "5000");

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${process.env.PORT}"`);
}

const configuredBasePath = process.env.BASE_PATH || "/";
const basePath = configuredBasePath.startsWith("/")
  ? configuredBasePath
  : `/${configuredBasePath}`;
const normalizedBasePath = basePath.endsWith("/") ? basePath : `${basePath}/`;

function staticSpaFallback(): Plugin {
  const basePrefix =
    normalizedBasePath === "/" ? "" : normalizedBasePath.replace(/\/$/, "");
  const fallbackHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>game night :D</title>
  </head>
  <body>
    <script>
      const base = ${JSON.stringify(basePrefix)};
      const pathname = window.location.pathname;
      const original = pathname + window.location.search + window.location.hash;
      const target = new URL(base + '/', window.location.origin);
      target.searchParams.set('__spa_route', original);
      window.location.replace(target.href);
    </script>
  </body>
</html>`;

  return {
    name: "static-spa-fallback",
    apply: "build" as const,
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "404.html",
        source: fallbackHtml,
      });
    },
  };
}

export default defineConfig({
  base: normalizedBasePath,
  plugins: [
    react(),
    tailwindcss({ optimize: false }),
    staticSpaFallback(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(
        import.meta.dirname,
        "..",
        "..",
        "attached_assets",
      ),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
