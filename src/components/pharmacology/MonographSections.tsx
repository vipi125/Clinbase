import React from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { SUS_COMPONENT_LABELS } from "@/services/evidence/constants";
import {
  DOSAGE_POPULATION_LABELS,
  INTERACTION_EVIDENCE_LEVEL_LABELS,
  INTERACTION_SEVERITY_LABELS,
  MONOGRAPH_WORKFLOW_STAGE_LABELS,
  THERAPEUTIC_GOAL_LABELS,
} from "@/services/pharmacology/constants";
import type {
  PharmacologyDosageDetail,
  PharmacologyInteractionDetail,
  PharmacologyMonographDetail,
  PharmacologySusAccessDetail,
} from "@/services/pharmacology/pharmacology-service";

const MONOGRAPH_FIELDS: readonly {
  readonly key: keyof PharmacologyMonographDetail;
  readonly label: string;
}[] = [
  { key: "mechanismOfAction", label: "Mecanismo de ação" },
  { key: "indications", label: "Indicações" },
  { key: "contraindications", label: "Contraindicações" },
  { key: "specialPrecautions", label: "Precauções" },
  { key: "adverseReactions", label: "Efeitos adversos relevantes" },
  { key: "renalAdjustment", label: "Ajuste renal" },
  { key: "hepaticAdjustment", label: "Ajuste hepático" },
  { key: "pregnancyLactation", label: "Gestação e lactação" },
  { key: "pediatricUse", label: "Uso pediátrico" },
  { key: "geriatricUse", label: "Uso geriátrico" },
  { key: "specialSituations", label: "Situações especiais" },
  { key: "monitoring", label: "Monitoramento" },
  { key: "brazilianDivergenceSummary", label: "Realidade brasileira e divergências" },
];

function DoseLine({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">{label}</dt>
      <dd className="tabular-clinical text-[var(--color-text-primary)]">{value}</dd>
    </div>
  );
}

export function ReviewStatusBanner({
  stage,
  reviewed,
}: {
  readonly stage: string;
  readonly reviewed: boolean;
}) {
  if (reviewed) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 border-l-2 border-amber-600 bg-amber-50/60 px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)] dark:border-amber-400 dark:bg-amber-950/20"
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
        aria-hidden="true"
      />
      <p>
        <strong className="text-[var(--color-text-primary)]">
          {MONOGRAPH_WORKFLOW_STAGE_LABELS[stage] ?? stage}.
        </strong>{" "}
        Conteúdo preparado a partir de fontes identificadas, visível apenas à
        equipe editorial. <strong>Não revisado por médico</strong>: não alimenta
        preenchimento automático de prescrição nem é exibido a leitores.
      </p>
    </div>
  );
}

export function MonographSections({
  monograph,
  dosages,
  interactions,
  susAccess,
}: {
  readonly monograph: PharmacologyMonographDetail;
  readonly dosages: readonly PharmacologyDosageDetail[];
  readonly interactions: readonly PharmacologyInteractionDetail[];
  readonly susAccess: readonly PharmacologySusAccessDetail[];
}) {
  const reviewed = monograph.workflowStage === "published";
  return (
    <div className="space-y-8">
      <ReviewStatusBanner stage={monograph.workflowStage} reviewed={reviewed} />

      <section aria-labelledby="monograph-heading" className="space-y-3">
        <h2
          id="monograph-heading"
          className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
        >
          Monografia terapêutica
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Classe: {monograph.pharmacologicalClass}. Campos ausentes permanecem
          em branco — nenhuma informação é preenchida por inferência.
        </p>
        <dl className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
          {MONOGRAPH_FIELDS.map(({ key, label }) => {
            const value = monograph[key];
            return (
              <div key={key} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
                <dt className="font-medium text-[var(--color-text-muted)]">{label}</dt>
                <dd className="leading-relaxed text-[var(--color-text-primary)]">
                  {typeof value === "string" && value.trim() ? (
                    value
                  ) : (
                    <span className="text-[var(--color-text-muted)]">
                      Sem informação revisada registrada.
                    </span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section aria-labelledby="schemes-heading" className="space-y-3">
        <h2
          id="schemes-heading"
          className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
        >
          Esquemas por indicação ({dosages.length})
        </h2>
        <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {dosages.map((d) => (
            <article key={d.id} className="space-y-2 py-4 text-xs">
              <header className="space-y-0.5">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {d.schemeTitle ?? d.indicationContext}
                </h3>
                <p className="text-[var(--color-text-secondary)]">
                  {DOSAGE_POPULATION_LABELS[d.population] ?? d.population} ·{" "}
                  {THERAPEUTIC_GOAL_LABELS[d.therapeuticGoal] ?? d.therapeuticGoal}
                  {d.careSetting ? ` · ${d.careSetting}` : ""} · Via {d.route}
                </p>
                <p className="text-[var(--color-text-muted)]">{d.indicationContext}</p>
              </header>
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                <DoseLine label="Dose inicial" value={d.startingDose} />
                <DoseLine label="Manutenção" value={d.maintenanceDose} />
                <DoseLine label="Dose-alvo" value={d.targetDose} />
                <DoseLine label="Dose de ataque" value={d.loadingDose} />
                <DoseLine label="Dose máxima" value={d.maxDose} />
                <DoseLine label="Frequência" value={d.frequency} />
                <DoseLine label="Intervalo / horário" value={d.doseInterval} />
                <DoseLine label="Duração" value={d.duration} />
              </dl>
              {d.titrationSchedule && (
                <p className="text-[var(--color-text-secondary)]">
                  <strong>Titulação:</strong> {d.titrationSchedule}
                </p>
              )}
              {d.renalAdjustmentNote && (
                <p className="text-[var(--color-text-secondary)]">
                  <strong>Renal:</strong> {d.renalAdjustmentNote}
                </p>
              )}
              {d.hepaticAdjustmentNote && (
                <p className="text-[var(--color-text-secondary)]">
                  <strong>Hepático:</strong> {d.hepaticAdjustmentNote}
                </p>
              )}
              {d.brazilianAlignmentNote && (
                <p className="text-[var(--color-text-secondary)]">
                  <strong>Brasil/SUS:</strong> {d.brazilianAlignmentNote}
                </p>
              )}
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Fonte: {d.sourceLocation ?? "localização não registrada"} · Status:{" "}
                {d.clinicalReviewStatus === "clinically_reviewed"
                  ? "revisado clinicamente"
                  : "extraído de fonte, aguardando revisão médica"}
              </p>
            </article>
          ))}
        </div>
      </section>

      {susAccess.length > 0 && (
        <section aria-labelledby="sus-access-heading" className="space-y-3">
          <h2
            id="sus-access-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Acesso no SUS, RENAME e PCDT
          </h2>
          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {susAccess.map((s) => (
              <article key={s.id} className="space-y-1.5 py-3 text-xs">
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {SUS_COMPONENT_LABELS[s.accessComponent] ?? s.accessComponent}
                  {s.verificationStatus !== "verified" && (
                    <span className="ml-2 font-normal text-amber-800 dark:text-amber-300">
                      · pendente de conferência documental
                    </span>
                  )}
                </p>
                {s.coveredIndication && <p>{s.coveredIndication}</p>}
                {s.accessCriteria && (
                  <p className="text-[var(--color-text-secondary)]">
                    <strong>Critérios:</strong> {s.accessCriteria}
                  </p>
                )}
                {s.dispensingResponsibility && (
                  <p className="text-[var(--color-text-secondary)]">
                    <strong>Dispensação:</strong> {s.dispensingResponsibility}
                  </p>
                )}
                {s.requiredDocuments.length > 0 && (
                  <p className="text-[var(--color-text-secondary)]">
                    <strong>Documentos:</strong> {s.requiredDocuments.join("; ")}
                  </p>
                )}
                {s.pcdtReferenceName && (
                  <p className="text-[var(--color-text-secondary)]">
                    <strong>PCDT:</strong> {s.pcdtReferenceName}
                    {s.pcdtVersion ? ` (${s.pcdtVersion})` : ""}
                    {s.pcdtUrl && (
                      <a
                        href={s.pcdtUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-1 inline-flex items-center gap-0.5 text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
                      >
                        documento oficial
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </p>
                )}
                {s.localVariationWarning && (
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {s.localVariationWarning}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="interactions-heading" className="space-y-3">
        <h2
          id="interactions-heading"
          className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
        >
          Interações registradas ({interactions.length})
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Lista editorial parcial. A ausência de uma interação aqui{" "}
          <strong>não significa</strong> que ela não exista: a CLINBASE não
          realiza verificação completa de interações.
        </p>
        {interactions.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-xs">
              <thead className="border-b border-[var(--color-border-strong)] text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-3 py-2">Com</th>
                  <th className="px-3 py-2">Gravidade</th>
                  <th className="px-3 py-2">Evidência</th>
                  <th className="px-3 py-2">Efeito e conduta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {interactions.map((i) => (
                  <tr key={i.id} className="align-top">
                    <td className="px-3 py-2 font-medium">{i.interactingSubstanceName}</td>
                    <td className="px-3 py-2">
                      {INTERACTION_SEVERITY_LABELS[i.severity] ?? i.severity}
                    </td>
                    <td className="px-3 py-2">
                      {INTERACTION_EVIDENCE_LEVEL_LABELS[i.evidenceLevel] ?? i.evidenceLevel}
                    </td>
                    <td className="px-3 py-2 leading-relaxed">
                      {i.clinicalEffect} <strong>Conduta:</strong> {i.management}
                      {i.sourceLocation && (
                        <span className="block text-[11px] text-[var(--color-text-muted)]">
                          Fonte: {i.sourceLocation}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {monograph.references.length > 0 && (
        <section aria-labelledby="monograph-refs-heading" className="space-y-2">
          <h2
            id="monograph-refs-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Referências da monografia
          </h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-xs text-[var(--color-text-secondary)]">
            {monograph.references.map((r, idx) => (
              <li key={idx}>
                {r.citation}
                {r.location ? ` — ${r.location}.` : ""}
                {r.url && (
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
                  >
                    acessar
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
