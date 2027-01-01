import { and, asc, eq, gte } from "drizzle-orm";
import { createSystemMonitorActorContext } from "@/db/internal/verified-actor";
import {
  withActorTransaction,
  type CloudflareRuntimeDbEnv,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { specialties } from "@/db/schema/clinical";
import { scientificMonitoringRuns } from "@/db/schema/scientific";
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
  readonly errors?: readonly { readonly specialtySlug: string; readonly error: string }[];
}

const CONCURRENCY_WINDOW_MS = 15 * 60 * 1000;

/**
 * Handler seguro para execucao agendada via Cloudflare Cron Triggers.
 *
 * Garantias:
 * - Utiliza EXCLUSIVAMENTE o ator de sistema dedicado `system_monitor` (nunca identidade humana).
 * - Previne execucoes simultaneas verificando runs `scheduled` ativas (`status = 'running'`)
 *   na janela de 15 minutos antes de iniciar novo lote.
 * - Rotaciona lotes controlados de especialidades por janela de dia do ano para respeitar
 *   limites de subrequests do Cloudflare Workers e evitar sobrecarga em APIs publicas.
 * - Isola falhas parciais por especialidade sem interromper a gravacao das demais.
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

  const preflight = await withActorTransaction(
    systemActor,
    async (tx) => {
      const windowStart = new Date(Date.now() - CONCURRENCY_WINDOW_MS);
      const runningRows = await tx
        .select({ id: scientificMonitoringRuns.id })
        .from(scientificMonitoringRuns)
        .where(
          and(
            eq(scientificMonitoringRuns.triggerMode, "scheduled"),
            eq(scientificMonitoringRuns.status, "running"),
            gte(scientificMonitoringRuns.startedAt, windowStart),
          ),
        )
        .limit(1);

      if (runningRows.length > 0) {
        return {
          alreadyRunningId: runningRows[0]!.id,
          activeSpecialties: [] as { id: string; slug: string }[],
        };
      }

      const activeSpecialties = await tx
        .select({ id: specialties.id, slug: specialties.slug })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.sortOrder), asc(specialties.name));

      return { alreadyRunningId: null, activeSpecialties };
    },
    {
      env,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  if (preflight.alreadyRunningId) {
    return {
      skipped: true,
      reason: `Execução agendada concorrente já em andamento (${preflight.alreadyRunningId}).`,
      batchSpecialtySlugs: [],
      results: [],
    };
  }

  const activeSpecialties = preflight.activeSpecialties;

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
  const errors: { specialtySlug: string; error: string }[] = [];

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

    try {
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
    } catch (err) {
      errors.push({
        specialtySlug: sp.slug,
        error: err instanceof Error ? err.message : "Erro inesperado no lote agendado.",
      });
    }
  }

  return {
    skipped: false,
    batchSpecialtySlugs: batch.map((b) => b.slug),
    results,
    ...(errors.length > 0 ? { errors } : {}),
  };
}
