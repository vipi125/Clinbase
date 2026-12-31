import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

/**
 * Launcher de preview local para `opennextjs-cloudflare preview` (workerd :8787).
 *
 * O Wrangler le `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_<BINDING>` de `process.env`
 * ao montar a emulacao local do Hyperdrive (antes de aplicar `.dev.vars` aos env bindings
 * do Worker). Este script carrega essas variaveis do `.dev.vars` local (ignorado pelo Git)
 * apenas em memoria, evitando colocar credenciais em `wrangler.jsonc` ou no historico do shell.
 */
const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
const childEnv = { ...process.env };

if (fs.existsSync(devVarsPath)) {
  const parsed = dotenv.parse(fs.readFileSync(devVarsPath, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (
      key.startsWith("CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_") &&
      !childEnv[key]
    ) {
      childEnv[key] = value;
    }
  }
}

const openNextCli = path.resolve(
  process.cwd(),
  "node_modules/@opennextjs/cloudflare/dist/cli/index.js",
);

const child = spawn(
  process.execPath,
  [openNextCli, "preview", ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: childEnv,
  },
);

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
