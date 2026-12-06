import { bindings, defineConfig, defineWorker } from "cf/config";

// Round 3 (user decision 2026-12-06): live AI and the admin alert email may run on the deployed Worker,
// but only for requests that carry the owner password (docs/ROUND3.md). Values are set by the user
// (dashboard: Worker > Settings > Variables and Secrets), never committed.
//
// LIVE_ON_CLOUDFLARE declares the four required values for production builds. A declared value that is
// not set on the Worker can make the deploy fail, so set this to false to ship the public demo (cached AI,
// no email) when the values are not there yet.
const LIVE_ON_CLOUDFLARE = true;

const required = () => ({
  OWNER_PASSWORD: bindings.secret(),
  GEMINI_API_KEY: bindings.secret(),
  RESEND_API_KEY: bindings.secret(),
  ALERT_EMAIL_TO: bindings.secret(),
});

// Local dev reads only declared names from the local secrets file, so dev declares the optional one too.
const forMode = (mode: string | undefined) =>
  mode === "development"
    ? { ...required(), ALERT_EMAIL_FROM: bindings.secret() }
    : LIVE_ON_CLOUDFLARE
      ? required()
      : {};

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
        ...forMode(mode),
      },
    }),
});
