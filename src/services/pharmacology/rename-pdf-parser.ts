import zlib from "node:zlib";
import { normalizePharmaText, toPharmaSlug } from "./ingestion-engine";

export interface ExtractedRenameRow {
  readonly dcbName: string;
  readonly normalizedIngredient: string;
  readonly concentration: string;
  readonly pharmaceuticalForm: string;
  readonly financingComponent:
    | "cbaf_atencao_basica"
    | "cesaf_estrategico"
    | "ceaf_especializado"
    | "hospitalar_sus";
  readonly atcCode: string | null;
  readonly pageNumber: number;
  readonly dedupKey: string;
}

export interface RenamePdfParseResult {
  readonly pagesProcessed: number;
  readonly rowsExtracted: number;
  readonly rows: readonly ExtractedRenameRow[];
  readonly skippedLines: number;
}

function decodePdfLiteralString(raw: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch === "\\") {
      const next = raw[i + 1];
      if (next && /[0-7]/.test(next)) {
        let oct = next;
        let advance = 1;
        if (raw[i + 2] && /[0-7]/.test(raw[i + 2]!)) {
          oct += raw[i + 2]!;
          advance = 2;
          if (raw[i + 3] && /[0-7]/.test(raw[i + 3]!)) {
            oct += raw[i + 3]!;
            advance = 3;
          }
        }
        bytes.push(parseInt(oct, 8) & 0xff);
        i += advance;
      } else if (next === "n" || next === "r" || next === "t") {
        bytes.push(0x20);
        i += 1;
      } else if (next === "(" || next === ")" || next === "\\") {
        bytes.push(next.charCodeAt(0));
        i += 1;
      }
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  }
  return Buffer.from(bytes).toString("latin1");
}

function mapRenameComponent(
  raw: string,
): ExtractedRenameRow["financingComponent"] | null {
  const norm = normalizePharmaText(raw);
  if (norm.includes("basico")) return "cbaf_atencao_basica";
  if (norm.includes("estrategico")) return "cesaf_estrategico";
  if (norm.includes("especializado")) return "ceaf_especializado";
  if (norm.includes("hospitalar")) return "hospitalar_sus";
  return null;
}

interface PositionedToken {
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

interface PdfCellBox {
  readonly x: number;
  readonly yTop: number;
  readonly yBottom: number;
}

function extractPositionedTokensFromStream(
  inflated: string,
): readonly PositionedToken[] {
  const tokens: PositionedToken[] = [];
  let curX = 0;
  let curY = 0;
  let scaleX = 1;
  let scaleY = 1;

  const opRe =
    /\bBT\b|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]|\[([\s\S]*?)\]\s*TJ|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;

  let m: RegExpExecArray | null;
  while ((m = opRe.exec(inflated)) !== null) {
    if (m[0] === "BT") {
      curX = 0;
      curY = 0;
      scaleX = 1;
      scaleY = 1;
    } else if (m[5] !== undefined && m[6] !== undefined) {
      scaleX = parseFloat(m[1]!) || 1;
      scaleY = parseFloat(m[4]!) || 1;
      curX = parseFloat(m[5]);
      curY = parseFloat(m[6]);
    } else if (m[7] !== undefined && m[8] !== undefined) {
      curX += parseFloat(m[7]) * scaleX;
      curY += parseFloat(m[8]) * scaleY;
    } else if (m[9] !== undefined) {
      const inner = [...m[9].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)]
        .map((s) => decodePdfLiteralString(s[1]!))
        .join("");
      const cleaned = inner.replace(/\s+/g, " ").trim();
      if (cleaned) {
        tokens.push({ x: curX, y: curY, text: cleaned });
      }
    } else if (m[10] !== undefined) {
      const cleaned = decodePdfLiteralString(m[10]).replace(/\s+/g, " ").trim();
      if (cleaned) {
        tokens.push({ x: curX, y: curY, text: cleaned });
      }
    }
  }
  return tokens;
}

/**
 * Parser geometrico deterministico das tabelas oficiais da RENAME 2024 (2a edicao, MS).
 * Extrai diretamente os retangulos de celula (`re`) da coluna DCB (x ~ 44) e da coluna
 * Concentracao (x ~ 199.9) no layout paisagem oficial (519pt de altura), garantindo
 * associacao 100% exata entre DCB mesclada e cada linha de concentracao/forma/componente/ATC.
 */
export function parseOfficialRename2024Pdf(
  pdfBuffer: Buffer,
): RenamePdfParseResult {
  const rawStr = pdfBuffer.toString("latin1");
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const rows: ExtractedRenameRow[] = [];
  const seenDedup = new Set<string>();

  let pagesProcessed = 0;
  let skippedLines = 0;
  let m: RegExpExecArray | null;

  while ((m = streamRe.exec(rawStr)) !== null) {
    let inflated: string;
    try {
      inflated = zlib.inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1");
    } catch {
      continue;
    }

    if (!inflated.includes("Componente de")) {
      continue;
    }

    const tokens = extractPositionedTokensFromStream(inflated);
    if (tokens.length === 0) continue;

    // Numero da pagina fica no topo da pagina paisagem (y > 495, ex.: "| 27")
    const pageTok = tokens.find(
      (t) => t.y > 495 && /\|\s*\d{1,3}/.test(t.text),
    );
    const pageNumber = pageTok
      ? Number(pageTok.text.match(/(\d{1,3})/)?.[1] ?? "0")
      : 0;

    // Extrai retangulos das celulas da tabela (`x y w h re`)
    const rectRe =
      /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+re\b/g;
    const dcbBoxes: PdfCellBox[] = [];
    const rowBoxes: PdfCellBox[] = [];

    let rm: RegExpExecArray | null;
    while ((rm = rectRe.exec(inflated)) !== null) {
      const rx = parseFloat(rm[1]!);
      const ry = parseFloat(rm[2]!);
      const rw = parseFloat(rm[3]!);
      const rh = parseFloat(rm[4]!);
      const yTop = Math.max(ry, ry + rh);
      const yBottom = Math.min(ry, ry + rh);
      const height = yTop - yBottom;

      // Ignora cabecalho azul superior (yTop > 470) ou linhas finas
      if (yTop > 470 || height < 10) continue;

      // Coluna DCB: x ~ 44, w ~ 155.9
      if (rx >= 35 && rx <= 60 && rw >= 130 && rw <= 180) {
        dcbBoxes.push({ x: rx, yTop, yBottom });
      }
      // Coluna Concentracao (define cada linha de apresentacao): x ~ 199.9, w ~ 110.5
      if (rx >= 185 && rx <= 215 && rw >= 90 && rw <= 130) {
        rowBoxes.push({ x: rx, yTop, yBottom });
      }
    }

    if (rowBoxes.length === 0 || dcbBoxes.length === 0) {
      continue;
    }

    pagesProcessed += 1;
    dcbBoxes.sort((a, b) => b.yTop - a.yTop);
    rowBoxes.sort((a, b) => b.yTop - a.yTop);

    const joinTokensInBand = (
      xMin: number,
      xMax: number,
      yBottom: number,
      yTop: number,
    ): string => {
      const inside = tokens
        .filter(
          (t) =>
            t.x >= xMin &&
            t.x < xMax &&
            t.y >= yBottom - 2 &&
            t.y <= yTop + 2,
        )
        .sort((a, b) => b.y - a.y || a.x - b.x);
      return inside
        .map((t) => t.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    };

    for (const rowBox of rowBoxes) {
      const midY = (rowBox.yTop + rowBox.yBottom) / 2;
      const matchingDcbBox = dcbBoxes.find(
        (b) => midY <= b.yTop + 2 && midY >= b.yBottom - 2,
      );
      if (!matchingDcbBox) {
        skippedLines += 1;
        continue;
      }

      const dcbName = joinTokensInBand(
        40,
        198,
        matchingDcbBox.yBottom,
        matchingDcbBox.yTop,
      );
      const concentration = joinTokensInBand(
        198,
        309,
        rowBox.yBottom,
        rowBox.yTop,
      );
      const pharmaceuticalForm = joinTokensInBand(
        309,
        452,
        rowBox.yBottom,
        rowBox.yTop,
      );
      const compText = joinTokensInBand(
        452,
        571,
        rowBox.yBottom,
        rowBox.yTop,
      );
      const atcRaw = joinTokensInBand(
        571,
        710,
        rowBox.yBottom,
        rowBox.yTop,
      );

      const financingComponent = mapRenameComponent(compText);
      const atcMatch = atcRaw.replace(/\s+/g, "").match(/[A-Z]\d{2}[A-Z]{2}\d{2}/);
      const atcCode = atcMatch ? atcMatch[0]! : null;

      if (!dcbName || !financingComponent || !pharmaceuticalForm) {
        skippedLines += 1;
        continue;
      }

      const normalizedIngredient = normalizePharmaText(dcbName);
      const dedupKey = `rename2024:${toPharmaSlug(dcbName).slice(0, 64)}:${toPharmaSlug(concentration || "na").slice(0, 32)}:${toPharmaSlug(pharmaceuticalForm).slice(0, 32)}:${financingComponent}`;

      if (!seenDedup.has(dedupKey)) {
        seenDedup.add(dedupKey);
        rows.push({
          dcbName,
          normalizedIngredient,
          concentration: concentration || "Conforme especificação RENAME",
          pharmaceuticalForm,
          financingComponent,
          atcCode,
          pageNumber,
          dedupKey,
        });
      }
    }
  }

  return {
    pagesProcessed,
    rowsExtracted: rows.length,
    rows,
    skippedLines,
  };
}
