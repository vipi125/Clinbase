import { INITIAL_SPECIALTIES } from "../../domain/navigation";
import { specialties } from "../schema/clinical";
import type { ClinbaseDb, ClinbaseTx } from "../runtime";

export interface SpecialtySeedRow {
  readonly slug: string;
  readonly name: string;
  readonly isPilot: boolean;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

/**
 * Gera exclusivamente a taxonomia estrutural das 18 especialidades oficiais
 * (incluindo Urologia entre as 4 piloto). Nao insere nenhuma doenca, medicamento,
 * protocolo ou conteudo clinico ficticio.
 */
export function buildStructuralSpecialtySeedRows(): SpecialtySeedRow[] {
  return INITIAL_SPECIALTIES.map((specialty, index) => ({
    slug: specialty.slug,
    name: specialty.name,
    isPilot: specialty.isPilot,
    sortOrder: index + 1,
    isActive: true,
  }));
}

/**
 * Seed estrutural idempotente (executar apenas com role clinbase_migrator em transacao autorizada).
 */
export async function seedStructuralSpecialties(
  db: ClinbaseDb | ClinbaseTx,
): Promise<{ upsertedCount: number }> {
  const rows = buildStructuralSpecialtySeedRows();

  for (const row of rows) {
    await db
      .insert(specialties)
      .values(row)
      .onConflictDoUpdate({
        target: specialties.slug,
        set: {
          name: row.name,
          isPilot: row.isPilot,
          sortOrder: row.sortOrder,
          isActive: row.isActive,
          updatedAt: new Date(),
        },
      });
  }

  return { upsertedCount: rows.length };
}
