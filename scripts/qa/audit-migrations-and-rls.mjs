import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const migrationsDir = path.join(root, "drizzle", "migrations");
const journalPath = path.join(migrationsDir, "meta", "_journal.json");

let failures = 0;

function pass(label, detail = "") {
  console.log(`[OK]   ${label}${detail ? ` — ${detail}` : ""}`);
}

function fail(label, detail = "") {
  failures += 1;
  console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ""}`);
}

function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*--[^\r\n]*/gm, " ")
    .replace(/\s--[^\r\n']*/g, " ");
}

function walkFiles(dir, extensions, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === ".open-next" ||
      entry.name === ".git"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, extensions, acc);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      acc.push(full);
    }
  }
  return acc;
}

function auditJournalAndSqlFiles() {
  if (!fs.existsSync(journalPath)) {
    fail("Journal de migrações", "drizzle/migrations/meta/_journal.json não encontrado");
    return [];
  }

  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
  const entries = Array.isArray(journal.entries) ? journal.entries : [];
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const journalTags = entries.map((e) => e.tag);
  const expectedFiles = journalTags.map((tag) => `${tag}.sql`);

  const prefixes = new Set();
  let orderOk = true;
  entries.forEach((entry, index) => {
    if (entry.idx !== index) {
      orderOk = false;
      fail("Ordem do journal", `entrada ${entry.tag} tem idx=${entry.idx}, esperado ${index}`);
    }
    const prefix = String(entry.tag).slice(0, 4);
    if (prefixes.has(prefix)) {
      orderOk = false;
      fail("Prefixo duplicado", `prefixo ${prefix} repetido no _journal.json`);
    }
    prefixes.add(prefix);
  });

  const missingFiles = expectedFiles.filter((file) => !sqlFiles.includes(file));
  const orphanFiles = sqlFiles.filter((file) => !expectedFiles.includes(file));

  if (missingFiles.length > 0) {
    fail("Arquivos SQL ausentes", missingFiles.join(", "));
  }
  if (orphanFiles.length > 0) {
    fail("Arquivos SQL órfãos fora do journal", orphanFiles.join(", "));
  }
  if (orderOk && missingFiles.length === 0 && orphanFiles.length === 0) {
    pass(
      "Journal e arquivos SQL sincronizados",
      `${entries.length} migrações (${journalTags[0]} .. ${journalTags[journalTags.length - 1]})`,
    );
  }

  return sqlFiles.map((file) => ({
    file,
    fullPath: path.join(migrationsDir, file),
    content: fs.readFileSync(path.join(migrationsDir, file), "utf8"),
  }));
}

function auditRlsAndSecurityDefiner(migrations) {
  const createdPublicTables = new Set();
  const enabledRlsTables = new Set();
  const forcedRlsTables = new Set();
  const securityDefinerHits = [];
  const publicPolicyHits = [];
  const rlsDowngradeHits = [];

  for (const mig of migrations) {
    const clean = stripSqlComments(mig.content);

    if (/\bSECURITY\s+DEFINER\b/i.test(clean)) {
      securityDefinerHits.push(mig.file);
    }

    // Captura CREATE TABLE [IF NOT EXISTS] ["schema".]"table" (sem schema => default public no PostgreSQL)
    const createTableRegex =
      /\bCREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:(?:"?([a-zA-Z_][a-zA-Z0-9_]*)"?)\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/gi;
    let m;
    while ((m = createTableRegex.exec(clean)) !== null) {
      const schema = (m[1] || "public").toLowerCase();
      const table = m[2].toLowerCase();
      if (schema === "public") {
        createdPublicTables.add(table);
      }
    }

    // Aplica transições em ordem cronológica das migrações (ENABLE / DISABLE / FORCE / NO FORCE)
    const rlsToggleRegex =
      /\bALTER\s+TABLE\s+(?:ONLY\s+)?(?:(?:"?([a-zA-Z_][a-zA-Z0-9_]*)"?)\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s+(ENABLE|DISABLE|FORCE|NO\s+FORCE)\s+ROW\s+LEVEL\s+SECURITY\b/gi;
    while ((m = rlsToggleRegex.exec(clean)) !== null) {
      const schema = (m[1] || "public").toLowerCase();
      const table = m[2].toLowerCase();
      const action = m[3].replace(/\s+/g, " ").toUpperCase();
      if (schema !== "public") continue;

      if (action === "ENABLE") enabledRlsTables.add(table);
      if (action === "DISABLE") {
        enabledRlsTables.delete(table);
        rlsDowngradeHits.push(`${mig.file}: DISABLE RLS em ${table}`);
      }
      if (action === "FORCE") forcedRlsTables.add(table);
      if (action === "NO FORCE") {
        forcedRlsTables.delete(table);
        rlsDowngradeHits.push(`${mig.file}: NO FORCE RLS em ${table}`);
      }
    }

    // Verifica CREATE/ALTER POLICY: proibido TO PUBLIC ou omissão de cláusula TO (que aplica a PUBLIC no PostgreSQL)
    const policyRegex = /\b(CREATE|ALTER)\s+POLICY\b[\s\S]*?;/gi;
    while ((m = policyRegex.exec(clean)) !== null) {
      const stmt = m[0];
      const kind = m[1].toUpperCase();
      const hasToClause = /\bTO\s+(?:CURRENT_USER|SESSION_USER|PUBLIC|"?[a-zA-Z_][a-zA-Z0-9_]*"?)/i.test(stmt);
      const grantsPublic = /\bTO\s+(?:[^;]*,\s*)?PUBLIC\b/i.test(stmt);
      if (grantsPublic) {
        publicPolicyHits.push(`${mig.file} (TO PUBLIC explícito)`);
        break;
      }
      if (kind === "CREATE" && !hasToClause) {
        publicPolicyHits.push(`${mig.file} (CREATE POLICY sem cláusula TO)`);
        break;
      }
    }
  }

  if (securityDefinerHits.length === 0) {
    pass("Zero SECURITY DEFINER nas migrações", `${migrations.length} arquivos verificados`);
  } else {
    fail("SECURITY DEFINER detectado", securityDefinerHits.join(", "));
  }

  if (rlsDowngradeHits.length === 0) {
    pass("Nenhum DISABLE/NO FORCE RLS nas migrações", "proteção monotônica preservada");
  } else {
    fail("Rebaixamento de RLS detectado", rlsDowngradeHits.join("; "));
  }

  if (publicPolicyHits.length === 0) {
    pass("Nenhuma política RLS aberta a PUBLIC", "todas as policies definem role explícita");
  } else {
    fail("Política RLS aberta a PUBLIC detectada", publicPolicyHits.join("; "));
  }

  const missingEnable = [...createdPublicTables].filter((t) => !enabledRlsTables.has(t));
  const missingForce = [...createdPublicTables].filter((t) => !forcedRlsTables.has(t));

  if (missingEnable.length === 0 && missingForce.length === 0) {
    pass(
      "Cobertura estática ENABLE + FORCE RLS",
      `${createdPublicTables.size}/${createdPublicTables.size} tabelas public criadas nas migrações`,
    );
  } else {
    if (missingEnable.length > 0) {
      fail("Tabelas public sem ENABLE RLS", missingEnable.join(", "));
    }
    if (missingForce.length > 0) {
      fail("Tabelas public sem FORCE RLS", missingForce.join(", "));
    }
  }
}

function auditHardcodedSecrets() {
  const explicitFiles = ["wrangler.jsonc", "package.json", ".env.example"]
    .map((rel) => path.join(root, rel))
    .filter((full) => fs.existsSync(full));

  const targets = [
    ...explicitFiles,
    ...walkFiles(path.join(root, "drizzle", "migrations"), [".sql"]),
    ...walkFiles(path.join(root, "src"), [".ts", ".tsx", ".js", ".mjs"]),
    ...walkFiles(path.join(root, "scripts"), [".js", ".mjs", ".ts"]),
    ...walkFiles(path.join(root, "docs"), [".md"]),
    ...walkFiles(path.join(root, ".agents"), [".md"]),
  ];

  const secretPatterns = [
    { name: "Neon token (npg_)", regex: /\bnpg_[A-Za-z0-9]{10,}\b/ },
    { name: "Resend key (re_)", regex: /\bre_[A-Za-z0-9]{20,}\b/ },
    { name: "GitHub PAT (ghp_)", regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
    { name: "Private key PEM", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
    {
      name: "PostgreSQL URL com credencial literal",
      regex:
        /postgres(?:ql)?:\/\/(?!user:|USER:|<|\$\{|clinbase_[a-z]+:(?:SENHA|PASSWORD|CHANGE_ME|<))[^/\s:'"`]+:[^/\s'"`@]{6,}@(?!(?:localhost|127\.0\.0\.1|host|example\.com|ep-exemplo)(?:[:/\s'"]|$))/i,
    },
  ];

  const findings = [];
  for (const filePath of targets) {
    const rel = path.relative(root, filePath).replace(/\\/g, "/");
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      // Ignora declarações de regex literais nos próprios scripts auditores
      if (
        (rel === "scripts/qa/audit-migrations-and-rls.mjs" || rel === "scripts/qa/audit-docs-and-env.mjs") &&
        /regex:\s*\//.test(line)
      ) {
        return;
      }
      for (const pattern of secretPatterns) {
        if (pattern.regex.test(line)) {
          findings.push(`${rel}:${idx + 1} (${pattern.name})`);
        }
      }
    });
  }

  if (findings.length === 0) {
    pass("Varredura estática de credenciais", `${targets.length} arquivos limpos (0 segredos literais)`);
  } else {
    fail("Possível segredo literal encontrado", findings.join("; "));
  }
}

console.log("=== CLINBASE — Auditoria Estática de Migrações, RLS e Segredos ===\n");
const migrations = auditJournalAndSqlFiles();
if (migrations.length > 0) {
  auditRlsAndSecurityDefiner(migrations);
}
auditHardcodedSecrets();

console.log("");
if (failures === 0) {
  console.log("Auditoria estática aprovada (0 falhas).");
} else {
  console.error(`Auditoria estática reprovada com ${failures} falha(s).`);
  process.exitCode = 1;
}
