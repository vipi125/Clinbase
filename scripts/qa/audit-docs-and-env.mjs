import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
let failures = 0;

function pass(label, detail = "") {
  console.log(`[OK]   ${label}${detail ? ` — ${detail}` : ""}`);
}

function fail(label, detail = "") {
  failures += 1;
  console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ""}`);
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    if (key) fields[key] = val;
  }
  return fields;
}

function auditRequiredDocs() {
  const required = [
    "AGENTS.md",
    "docs/PROJECT_GOVERNANCE.md",
    "docs/ENGINEERING_ENVIRONMENT.md",
    "docs/README.md",
    "docs/architecture/DATABASE_SCHEMA.md",
    ".env.example",
    ".agents/rules/clinbase-governance.md",
    ".agents/rules/frontend-design.md",
  ];
  const missing = required.filter((rel) => !fs.existsSync(path.join(root, rel)));
  if (missing.length === 0) {
    pass("Documentos e regras obrigatórios", `${required.length}/${required.length} presentes`);
  } else {
    fail("Arquivos obrigatórios ausentes", missing.join(", "));
  }
}

function auditLatestMigrationDocumented() {
  const journalPath = path.join(root, "drizzle", "migrations", "meta", "_journal.json");
  const schemaDocPath = path.join(root, "docs", "architecture", "DATABASE_SCHEMA.md");
  if (!fs.existsSync(journalPath) || !fs.existsSync(schemaDocPath)) {
    fail("Sincronismo schema vs. migrações", "arquivo _journal.json ou DATABASE_SCHEMA.md ausente");
    return;
  }
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
  const entries = journal.entries || [];
  const latest = entries[entries.length - 1];
  const docContent = fs.readFileSync(schemaDocPath, "utf8");
  if (latest && docContent.includes(latest.tag)) {
    pass("Última migração documentada", `${latest.tag} presente em DATABASE_SCHEMA.md`);
  } else {
    fail("Última migração não documentada", `${latest?.tag ?? "(desconhecida)"} ausente em DATABASE_SCHEMA.md`);
  }
}

function auditRulesAndSkills() {
  const agentsMdPath = path.join(root, "AGENTS.md");
  const rulesDir = path.join(root, ".agents", "rules");
  const skillsDir = path.join(root, ".agents", "skills");

  let alwaysOnBytes = 0;
  let onDemandRuleBytes = 0;

  if (fs.existsSync(agentsMdPath)) {
    const bytes = fs.statSync(agentsMdPath).size;
    alwaysOnBytes += bytes;
    if (bytes <= 12288) {
      pass("Tamanho de AGENTS.md", `${bytes} B (limite recomendado <= 12.288 B)`);
    } else {
      fail("AGENTS.md muito extenso", `${bytes} B (> 12.288 B)`);
    }
  }

  if (fs.existsSync(rulesDir)) {
    const ruleFiles = fs.readdirSync(rulesDir).filter((f) => f.endsWith(".md")).sort();
    for (const file of ruleFiles) {
      const full = path.join(rulesDir, file);
      const content = fs.readFileSync(full, "utf8");
      const bytes = Buffer.byteLength(content, "utf8");
      const fm = parseFrontmatter(content);
      const trigger = fm?.trigger || "always_on";

      if (bytes > 24576) {
        fail(`Rule excede limite oficial (${file})`, `${bytes} B > 24.576 B`);
      }
      if (trigger === "always_on") {
        alwaysOnBytes += bytes;
      } else {
        onDemandRuleBytes += bytes;
      }
    }
    if (alwaysOnBytes <= 12288) {
      pass(
        "Orçamento de contexto das Rules",
        `sempre-ativo=${alwaysOnBytes} B (teto operacional <= 12.288 B), sob-demanda=${onDemandRuleBytes} B (${ruleFiles.length} rules)`,
      );
    } else {
      fail(
        "Contexto sempre-ativo acima do teto operacional",
        `sempre-ativo=${alwaysOnBytes} B (> 12.288 B)`,
      );
    }
  }

  if (!fs.existsSync(skillsDir)) {
    fail("Diretório .agents/skills ausente", "nenhuma skill encontrada");
    return;
  }

  const skillDirs = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  let skillBytesTotal = 0;
  let validSkills = 0;
  for (const dirName of skillDirs) {
    const skillPath = path.join(skillsDir, dirName, "SKILL.md");
    if (!fs.existsSync(skillPath)) {
      fail(`Skill inválida (${dirName})`, "SKILL.md ausente");
      continue;
    }
    const content = fs.readFileSync(skillPath, "utf8");
    const bytes = Buffer.byteLength(content, "utf8");
    skillBytesTotal += bytes;
    const fm = parseFrontmatter(content);
    if (!fm || !fm.name || !fm.description) {
      fail(`Frontmatter incompleto (${dirName})`, "exige name e description");
      continue;
    }
    if (fm.name !== dirName) {
      fail(`Nome da skill diverge do diretório (${dirName})`, `frontmatter name=${fm.name}`);
      continue;
    }
    if (bytes > 12288) {
      fail(`SKILL.md muito extenso (${dirName})`, `${bytes} B > 12.288 B`);
      continue;
    }
    validSkills += 1;
  }

  if (validSkills === skillDirs.length && skillDirs.length > 0) {
    pass(
      "Validação das Skills especializadas",
      `${validSkills}/${skillDirs.length} válidas (total SKILL.md=${skillBytesTotal} B, carregadas sob demanda)`,
    );
  }
}

function auditEnvAndGitSafety() {
  const mustBeIgnored = [".env.local", ".dev.vars", ".neon"];
  const notIgnored = [];
  for (const item of mustBeIgnored) {
    const res = spawnSync("git", ["check-ignore", "-q", item], {
      cwd: root,
      encoding: "utf8",
    });
    if (res.status !== 0) {
      notIgnored.push(item);
    }
  }
  if (notIgnored.length === 0) {
    pass("Proteção .gitignore", `${mustBeIgnored.join(", ")} confirmados individualmente`);
  } else {
    fail("Proteção .gitignore incompleta", `não ignorados: ${notIgnored.join(", ")}`);
  }

  const trackedSecrets = spawnSync(
    "git",
    ["ls-files", ".env", ".env.local", ".env.production", ".dev.vars", ".neon", "*.pem", "*.key"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  const trackedList = (trackedSecrets.stdout || "").trim();
  if (!trackedList) {
    pass("Arquivos sensíveis não rastreados", "0 arquivos locais sensíveis no índice Git");
  } else {
    fail("Arquivo sensível rastreado no Git", trackedList);
  }

  const envExamplePath = path.join(root, ".env.example");
  if (fs.existsSync(envExamplePath)) {
    const content = fs.readFileSync(envExamplePath, "utf8");
    const leakChecks = [
      { name: "Neon token", regex: /\bnpg_[A-Za-z0-9]{10,}\b/ },
      { name: "Resend key", regex: /\bre_[A-Za-z0-9]{20,}\b/ },
      { name: "GitHub PAT", regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
      { name: "Private key PEM", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
      { name: "Endpoint Neon real", regex: /ep-(?!exemplo)[a-z0-9-]+\.[a-z0-9-]+\.aws\.neon\.tech/i },
    ];
    const hit = leakChecks.find((c) => c.regex.test(content));
    if (!hit) {
      pass(".env.example sanitizado", "sem credenciais ou endpoints reais");
    } else {
      fail(".env.example contém possível dado real", hit.name);
    }
  }
}

console.log("=== CLINBASE — Auditoria de Documentação, Rules, Skills e Higiene de Ambiente ===\n");
auditRequiredDocs();
auditLatestMigrationDocumented();
auditRulesAndSkills();
auditEnvAndGitSafety();

console.log("");
if (failures === 0) {
  console.log("Auditoria de docs/ambiente aprovada (0 falhas).");
} else {
  console.error(`Auditoria de docs/ambiente reprovada com ${failures} falha(s).`);
  process.exitCode = 1;
}
