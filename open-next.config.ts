import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({
  // Cache incremental em R2 sera avaliado na Fase 2+, preservando isolamento por usuario (RLS).
});
