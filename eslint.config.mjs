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
          ],
        },
      ],
    },
  },
  {
    files: ["src/db/actor.ts", "src/auth/**/*.{ts,tsx}", "tests/**/*.{ts,tsx}"],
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
