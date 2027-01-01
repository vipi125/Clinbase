import { asc, eq } from "drizzle-orm";
import { createSystemMonitorActorContext } from "@/db/internal/verified-actor";
import {
  withActorTransaction,
  type CloudflareRuntimeDbEnv,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { specialties } from "@/db/schema/clinical";
import {
  executeScientificMonitoringRun,
  type ExecuteMonitoringRunResult,
} from "@/services/evidence/monitoring-service";

export interface ScheduledMonitoringEnv extends CloudflareRuntimeDbEnv {
  /**
   * Trava explicita de ativacao do agendamento (nunca habilitado em producao
   * sem autorizacao explicita de deploy e provisionamento de triggers.crons).
   */
  readonly CLINBASE_ENABLE_SCHEDULED_MONITORING?: string;
  readonly CLINBASE_ENV?: string;
}

export interface ScheduledMonitoringOutcome {
  readonly skipped: boolean;
  readonly reason?: string;
  readonly batchSpecialtySlugs: readonly string[];
  readonly results: readonly ExecuteMonitoringRunResult[];
}

/**
 * Handler seguro para execucao agendada via Cloudflare Cron Triggers.
 *
 * Garantias:
 * - Utiliza EXCLUSIVAMENTE o ator de sistema dedicado `system_monitor` (nunca identidade humana).
 * - Rotaciona lotes controlados de especialidades por janela de dia do ano para respeitar
 *   limites de subrequests do Cloudflare Workers e evitar sobrecarga em APIs publicas.
 * - Inclui fontes oficiais brasileiras (CONITEC, MS RSS, ANVISA Dados Abertos) + Europe PMC.
 * - Bloqueado por padrao quando `CLINBASE_ENABLE_SCHEDULED_MONITORING !== 'true'`
 *   ou em producao sem ativacao formal.
 */
export async function handleScheduledScientificMonitoring(
  controller: { readonly cron?: string; readonly scheduledTime?: number },
  env: ScheduledMonitoringEnv,
  options: RuntimeConnectionOptions & {
    readonly fetchImpl?: typeof fetch;
    readonly timeoutMs?: number;
    readonly batchSize?: number;
  } = {},
): Promise<ScheduledMonitoringOutcome> {
  if (env.CLINBASE_ENABLE_SCHEDULED_MONITORING !== "true") {
    return {
      skipped: true,
      reason:
        "Monitoramento agendado desabilitado (defina CLINBASE_ENABLE_SCHEDULED_MONITORING='true' no ambiente autorizado).",
      batchSpecialtySlugs: [],
      results: [],
    };
  }

  const systemActor = createSystemMonitorActorContext();
  const batchSize = Math.min(Math.max(options.batchSize ?? 2, 1), 3);

  const activeSpecialties = await withActorTransaction(
    systemActor,
    async (tx) =>
      tx
        .select({ id: specialties.id, slug: specialties.slug })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.sortOrder), asc(specialties.name)),
    {
      env,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  if (activeSpecialties.length === 0) {
    return {
      skipped: true,
      reason: "Nenhuma especialidade ativa encontrada para monitoramento.",
      batchSpecialtySlugs: [],
      results: [],
    };
  }

  // Rotacao deterministica do lote de especialidades com base na janela de horario
  const refTime = controller.scheduledTime ?? Date.now();
  const daySlot = Math.floor(refTime / 86_400_000);
  const totalBatches = Math.ceil(activeSpecialties.length / batchSize);
  const batchIndex = daySlot % totalBatches;
  const start = batchIndex * batchSize;
  const batch = activeSpecialties.slice(start, start + batchSize);

  const results: ExecuteMonitoringRunResult[] = [];

  for (let idx = 0; idx < batch.length; idx++) {
    const sp = batch[idx]!;
    // Na primeira especialidade do lote, inclui fontes nacionais oficiais (CONITEC, MS, ANVISA)
    const providers =
      idx === 0
        ? [
            "europepmc" as const,
            "conitec_portal" as const,
            "ms_rss" as const,
            "anvisa_dados_abertos" as const,
          ]
        : ["europepmc" as const, "br_societies_openalex" as const];

    const run = await executeScientificMonitoringRun(
      systemActor,
      {
        providers,
        specialtyId: sp.id,
        maxPerProvider: 3,
        includeRetractionAudit: idx === 0,
        triggerMode: "scheduled",
      },
      {
        env,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
        fetchImpl: options.fetchImpl,
        timeoutMs: options.timeoutMs ?? 8000,
      },
    );
    results.push(run);
  }

  return {
    skipped: false,
    batchSpecialtySlugs: batch.map((b) => b.slug),
    results,
  };
}
