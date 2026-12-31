import React from "react";
import { AlertTriangle, Info } from "lucide-react";

interface ChapterMarkdownContentProps {
  readonly markdown: string;
}

type CalloutKind = "info" | "important" | "warning";

type ParsedBlock =
  | { readonly type: "heading"; readonly text: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | {
      readonly type: "callout";
      readonly kind: CalloutKind;
      readonly lines: readonly string[];
    }
  | {
      readonly type: "table";
      readonly headers: readonly string[];
      readonly rows: readonly (readonly string[])[];
    };

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Suporta apenas **negrito**, `valor/dose` e *itálico* sem usar dangerouslySetInnerHTML
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={idx}
          className="font-semibold text-[var(--color-text-primary)]"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="tabular-clinical rounded bg-[var(--color-surface-subtle)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--color-brand-primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableCells(trimmed);
  return (
    cells.length >= 2 && cells.every((cell) => /^:?-{2,}:?$/.test(cell))
  );
}

function parseMarkdownBlocks(markdown: string): ParsedBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ParsedBlock[] = [];
  let paragraphLines: string[] = [];
  let ulItems: string[] = [];
  let olItems: string[] = [];

  function flushAll() {
    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", text: paragraphLines.join(" ").trim() });
      paragraphLines = [];
    }
    if (ulItems.length > 0) {
      blocks.push({ type: "ul", items: ulItems });
      ulItems = [];
    }
    if (olItems.length > 0) {
      blocks.push({ type: "ol", items: olItems });
      olItems = [];
    }
  }

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? "";
    const line = rawLine.trim();

    if (!line) {
      flushAll();
      continue;
    }

    // Tabela Markdown (cabecalho + separador + linhas)
    const nextLine = lines[i + 1]?.trim() ?? "";
    if (line.includes("|") && isTableSeparatorLine(nextLine)) {
      flushAll();
      const headers = splitTableCells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = (lines[i] ?? "").trim();
        if (!rowLine || !rowLine.includes("|")) {
          i -= 1;
          break;
        }
        rows.push(splitTableCells(rowLine));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Bloco de alerta ou nota clinica (> [!WARNING], > [!IMPORTANT], > texto)
    if (line.startsWith(">")) {
      flushAll();
      let kind: CalloutKind = "info";
      const calloutLines: string[] = [];

      while (i < lines.length) {
        const qLine = (lines[i] ?? "").trim();
        if (!qLine.startsWith(">")) {
          i -= 1;
          break;
        }
        const stripped = qLine.replace(/^>\s?/, "").trim();
        if (calloutLines.length === 0) {
          if (/^\[!(WARNING|CAUTION|ALERTA)\]/i.test(stripped)) {
            kind = "warning";
            const rest = stripped
              .replace(/^\[!(WARNING|CAUTION|ALERTA)\]\s*/i, "")
              .trim();
            if (rest) calloutLines.push(rest);
            i += 1;
            continue;
          }
          if (/^\[!(IMPORTANT|IMPORTANTE)\]/i.test(stripped)) {
            kind = "important";
            const rest = stripped
              .replace(/^\[!(IMPORTANT|IMPORTANTE)\]\s*/i, "")
              .trim();
            if (rest) calloutLines.push(rest);
            i += 1;
            continue;
          }
          if (/^\[!(NOTE|INFO|NOTA)\]/i.test(stripped)) {
            kind = "info";
            const rest = stripped
              .replace(/^\[!(NOTE|INFO|NOTA)\]\s*/i, "")
              .trim();
            if (rest) calloutLines.push(rest);
            i += 1;
            continue;
          }
        }
        if (stripped) {
          calloutLines.push(stripped);
        }
        i += 1;
      }

      if (calloutLines.length > 0) {
        blocks.push({ type: "callout", kind, lines: calloutLines });
      }
      continue;
    }

    const headingMatch = line.match(/^#{2,4}\s+(.+)$/);
    if (headingMatch?.[1]) {
      flushAll();
      blocks.push({ type: "heading", text: headingMatch[1].trim() });
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch?.[1]) {
      if (paragraphLines.length > 0) {
        blocks.push({
          type: "paragraph",
          text: paragraphLines.join(" ").trim(),
        });
        paragraphLines = [];
      }
      if (olItems.length > 0) {
        blocks.push({ type: "ol", items: olItems });
        olItems = [];
      }
      ulItems.push(ulMatch[1].trim());
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch?.[1]) {
      if (paragraphLines.length > 0) {
        blocks.push({
          type: "paragraph",
          text: paragraphLines.join(" ").trim(),
        });
        paragraphLines = [];
      }
      if (ulItems.length > 0) {
        blocks.push({ type: "ul", items: ulItems });
        ulItems = [];
      }
      olItems.push(olMatch[1].trim());
      continue;
    }

    if (ulItems.length > 0) {
      blocks.push({ type: "ul", items: ulItems });
      ulItems = [];
    }
    if (olItems.length > 0) {
      blocks.push({ type: "ol", items: olItems });
      olItems = [];
    }
    paragraphLines.push(line);
  }

  flushAll();

  return blocks;
}

/**
 * Renderizador editorial seguro de Markdown clinico (zero dangerouslySetInnerHTML).
 * Suporta paragrafos, subtitulos, listas, tabelas estruturadas e blocos de alerta/nota.
 */
export function ChapterMarkdownContent({
  markdown,
}: ChapterMarkdownContentProps) {
  const blocks = parseMarkdownBlocks(markdown);

  return (
    <div className="space-y-3.5 text-[15px] leading-[1.7] text-[var(--color-text-secondary)]">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <h3
              key={index}
              className="pt-2 text-sm font-semibold text-[var(--color-text-primary)]"
            >
              {renderInlineFormatting(block.text)}
            </h3>
          );
        }

        if (block.type === "ul") {
          return (
            <ul
              key={index}
              className="list-disc space-y-1.5 pl-5 marker:text-[var(--color-brand-accent)]"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineFormatting(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol
              key={index}
              className="tabular-clinical list-decimal space-y-1.5 pl-5 marker:font-mono marker:text-xs marker:text-[var(--color-text-muted)]"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineFormatting(item)}</li>
              ))}
            </ol>
          );
        }

        if (block.type === "callout") {
          const isWarning = block.kind === "warning";
          const isImportant = block.kind === "important";
          return (
            <aside
              key={index}
              role={isWarning ? "note" : undefined}
              className={`flex items-start gap-2.5 border-l-2 px-3.5 py-2.5 text-sm leading-relaxed ${
                isWarning
                  ? "border-amber-600 bg-amber-50/70 text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
                  : isImportant
                    ? "border-[var(--color-brand-primary)] bg-[var(--color-surface-card)] text-[var(--color-text-primary)]"
                    : "border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] text-[var(--color-text-secondary)]"
              }`}
            >
              {isWarning ? (
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1">
                {block.lines.map((line, lIdx) => (
                  <p key={lIdx}>{renderInlineFormatting(line)}</p>
                ))}
              </div>
            </aside>
          );
        }

        if (block.type === "table") {
          return (
            <div
              key={index}
              className="overflow-x-auto border-y border-[var(--color-border-subtle)]"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        scope="col"
                        className="px-3 py-2 font-semibold text-[var(--color-text-primary)]"
                      >
                        {renderInlineFormatting(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {block.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          className="tabular-clinical px-3 py-2 align-top text-[var(--color-text-secondary)]"
                        >
                          {renderInlineFormatting(row[cIdx] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return <p key={index}>{renderInlineFormatting(block.text)}</p>;
      })}
    </div>
  );
}
