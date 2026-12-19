import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

const cache = await createWorkersCacheConfig();

export default defineConfig({
  accountId: "8209d4194cbe49a2337a58d13b3ebf42",
  worker: defineWorker({
    ...cache,
    name: "ilham-imovie",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-19",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    domains: ["imovie.web.id", "www.imovie.web.id"],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*", "!/_catalog/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
    },
  }),
});
