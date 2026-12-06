import { bindings, defineConfig, defineWorker } from "cf/config";

// GEMINI_API_KEY is declared only for local dev (vite dev, mode "development"), so `npm run dev` can read
// the key from the local env file or the shell. Production builds never declare it: the deployed Worker
// has no key binding and always serves the cached Stage 2 answer (no spend on the live site).
const devOnly = (mode: string | undefined) =>
  mode === "development" ? { GEMINI_API_KEY: bindings.secret() } : {};

export default defineConfig({
  worker: ({ mode }) =>
    defineWorker({
      name: "signal-in-the-noise",
      entrypoint: "vinext/server/fetch-handler",
      compatibilityDate: "2026-12-06",
      compatibilityFlags: ["nodejs_compat"],
      assets: {
        htmlHandling: "none",
        notFoundHandling: "none",
        runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
      },
      env: {
        ASSETS: bindings.assets(),
        IMAGES: bindings.images(),
        ...devOnly(mode),
      },
    }),
});
