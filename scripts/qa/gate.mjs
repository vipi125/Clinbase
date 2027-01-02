import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const modeArg = args.find((a) => a.startsWith("--mode="));
const mode = modeArg ? modeArg.split("=")[1] : "gate";
const keepGoing = args.includes("--keep-going");

const gateSteps = [
  { id: "qa:db-static", label: "Auditoria estática SQL/RLS/segredos" },
  { id: "qa:docs-env", label: "Auditoria docs/rules/skills/env" },
  { id: "typecheck", label: "TypeScript strict (tsc --noEmit)" },
  { id: "lint", label: "ESLint" },
  { id: "test", label: "Vitest (testes unitários)" },
];

const fullExtraSteps = [
  { id: "qa:db-live", label: "Auditoria live read-only (clinbase_dev)" },
  { id: "build", label: "Build Next.js" },
  { id: "build:cf", label: "Build OpenNext / Cloudflare Workers" },
];

const steps = mode === "full" ? [...gateSteps, ...fullExtraSteps] : gateSteps;

function runNpmScript(scriptId) {
  if (process.platform === "win32") {
    return spawnSync("cmd.exe", ["/d", "/s", "/c", `npm.cmd run ${scriptId}`], {
      cwd: process.cwd(),
      stdio: "inherit",
      shell: false,
    });
  }
  return spawnSync("npm", ["run", scriptId], {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: false,
  });
}

console.log(`=== CLINBASE — Quality Gate (${mode.toUpperCase()}) ===\n`);

const results = [];
let failed = false;

for (const step of steps) {
  const start = Date.now();
  console.log(`\n--- [${step.id}] ${step.label} ---`);
  const res = runNpmScript(step.id);
  const elapsedSec = ((Date.now() - start) / 1000).toFixed(1);
  const ok = res.status === 0;
  results.push({ ...step, ok, elapsedSec });
  if (!ok) {
    failed = true;
    if (!keepGoing) break;
  }
}

console.log("\n=== Resumo do Quality Gate ===");
for (const r of results) {
  console.log(`${r.ok ? "[PASS]" : "[FAIL]"} ${r.id.padEnd(14)} ${r.elapsedSec.padStart(5)}s — ${r.label}`);
}

if (failed) {
  process.exitCode = 1;
} else {
  const totalSec = results.reduce((sum, r) => sum + Number(r.elapsedSec), 0).toFixed(1);
  console.log(`\nQuality Gate (${mode}) aprovado: ${results.length}/${steps.length} etapas em ${totalSec}s.`);
}
