import type {
  LibraryDiseaseSummary,
  LibraryDiseaseTreeNode,
} from "./types";

const MAX_DISEASE_TREE_DEPTH = 4;

function compareDiseaseNodes(
  a: LibraryDiseaseSummary,
  b: LibraryDiseaseSummary,
): number {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  return a.name.localeCompare(b.name, "pt-BR");
}

/**
 * Constroi a arvore hierarquica de capitulos/doencas publicados a partir das linhas
 * retornadas pelo PostgreSQL sob FORCE RLS.
 *
 * Garantias:
 * - Ordenacao deterministica por `sortOrder ASC`, desempate alfabetico `pt-BR`.
 * - Promocao segura de nos orfaos: se um capitulo filho e `public_selected` mas o pai
 *   e `authenticated_only` (invisivel ao visitante anonimo via RLS), o filho e promovido
 *   para a raiz visivel (`depth = 1`) sem se perder.
 * - Protecao contra ciclos e profundidade excessiva (limite de 4 niveis).
 */
export function buildDiseaseHierarchyTree(
  rows: readonly LibraryDiseaseSummary[],
): LibraryDiseaseTreeNode[] {
  if (rows.length === 0) {
    return [];
  }

  const byId = new Map<string, LibraryDiseaseSummary>();
  for (const row of rows) {
    byId.set(row.id, row);
  }

  const childrenByParent = new Map<string, LibraryDiseaseSummary[]>();
  const roots: LibraryDiseaseSummary[] = [];

  for (const row of rows) {
    const hasVisibleParent =
      row.parentId !== null &&
      row.parentId !== row.id &&
      byId.has(row.parentId);

    if (hasVisibleParent && row.parentId !== null) {
      const bucket = childrenByParent.get(row.parentId);
      if (bucket) {
        bucket.push(row);
      } else {
        childrenByParent.set(row.parentId, [row]);
      }
    } else {
      roots.push(row);
    }
  }

  roots.sort(compareDiseaseNodes);
  for (const bucket of childrenByParent.values()) {
    bucket.sort(compareDiseaseNodes);
  }

  const visited = new Set<string>();

  function materialize(
    row: LibraryDiseaseSummary,
    depth: number,
  ): LibraryDiseaseTreeNode | null {
    if (visited.has(row.id) || depth > MAX_DISEASE_TREE_DEPTH) {
      return null;
    }
    visited.add(row.id);

    const rawChildren = childrenByParent.get(row.id) ?? [];
    const childNodes: LibraryDiseaseTreeNode[] = [];
    if (depth < MAX_DISEASE_TREE_DEPTH) {
      for (const child of rawChildren) {
        const node = materialize(child, depth + 1);
        if (node) {
          childNodes.push(node);
        }
      }
    }

    return {
      ...row,
      depth,
      children: childNodes,
    };
  }

  const tree: LibraryDiseaseTreeNode[] = [];
  for (const root of roots) {
    const node = materialize(root, 1);
    if (node) {
      tree.push(node);
    }
  }

  // Fallback defensivo: caso algum conjunto de linhas forme um ciclo isolado em mock/dados corrompidos
  const remaining = rows
    .filter((row) => !visited.has(row.id))
    .sort(compareDiseaseNodes);
  for (const orphan of remaining) {
    const node = materialize(orphan, 1);
    if (node) {
      tree.push(node);
    }
  }

  return tree;
}
