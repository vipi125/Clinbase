import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/db/internal/verified-actor",
                "@/db/internal/verified-actor*",
                "**/db/internal/verified-actor",
                "**/db/internal/verified-actor*",
                "./internal/verified-actor",
                "../internal/verified-actor",
              ],
              message:
                "createServerVerifiedActorContext e restrito ao modulo de autenticacao (src/auth/** — getActorContext). Nao importar em rotas ou servicos comuns.",
            },
            {
              group: [
                "@/auth/internal/*",
                "**/auth/internal/*",
                "./internal/actor-context-core",
                "../internal/actor-context-core",
              ],
              message:
                "resolveActorContextInternal e restrito a src/auth/actor-context.ts e testes unitarios. Utilize getActorContext() da API publica.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/db/actor.ts",
      "src/auth/actor-context.ts",
      "src/auth/internal/**/*.{ts,tsx}",
      "src/workers/scheduled-monitoring.ts",
      "scripts/pharmacology/ingest-official-br.ts",
      "scripts/pharmacology/ingest-national-br.ts",
      "scripts/pharmacology/seed-icfer-monographs.ts",
      "scripts/clinical/update-five-chapters-stage10.ts",
      "tests/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    ignores: [
      ".next/**",
      ".open-next/**",
      ".wrangler/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "cloudflare-env.d.ts",
    ],
  },
];

export default eslintConfig;
