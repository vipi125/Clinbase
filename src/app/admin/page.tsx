import React from "react";
import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import {
  EDITORIAL_ROLES,
  getAdminDashboardMetrics,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const access = await requireAdminPageActor("/admin", EDITORIAL_ROLES);
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const metrics = await getAdminDashboardMetrics(access.actor);
  const isAdmin = access.actor.role === "admin";
  const isReviewer =
    access.actor.role === "clinical_reviewer" || isAdmin;

  const metricRows: Array<{
    readonly label: string;
    readonly value: number;
    readonly hint: string;
    readonly href: string;
  }> = [
    {
      label: "Doenças cadastradas",
      value: metrics.totalDiseases,
      hint: "Total na biblioteca editorial",
      href: "/admin/biblioteca/doencas",
    },
    {
      label: "Rascunhos",
      value: metrics.drafts,
      hint:
        metrics.changesRequested > 0
          ? `${metrics.changesRequested} com correção solicitada`
          : "Em elaboração",
      href: "/admin/biblioteca/doencas?status=draft",
    },
    {
      label: "Em revisão",
      value: metrics.inReview,
      hint:
        metrics.approvedAwaitingPublish > 0
          ? `${metrics.approvedAwaitingPublish} aprovado(s) aguardando publicação`
          : "Fila de revisão clínica",
      href: "/admin/revisoes",
    },
    {
      label: "Publicados",
      value: metrics.published,
      hint: "Servidos via snapshot imutável",
      href: "/admin/biblioteca/doencas?status=published",
    },
    {
      label: "Fontes científicas",
      value: metrics.totalSources,
      hint: "Referências cadastradas",
      href: "/admin/fontes",
    },
  ];

  if (isAdmin && metrics.totalUsers !== null) {
    metricRows.push({
      label: "Usuários cadastrados",
      value: metrics.totalUsers,
      hint: "Perfis ativos na plataforma",
      href: "/admin/usuarios",
    });
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div className="space-y-1.5">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
            Painel Editorial e Governança
          </h1>
          <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
            Indicadores reais calculados diretamente do banco de dados. Toda
            publicação clínica exige revisão qualificada, fontes rastreáveis e
            snapshot imutável.
          </p>
        </div>

        <Link
          href="/admin/biblioteca/doencas/nova"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nova doença / capítulo
        </Link>
      </header>

      {/* Grade limpa de indicadores reais (filetes 1px, sem cards inflados) */}
      <section aria-labelledby="indicadores-heading" className="space-y-3">
        <h2
          id="indicadores-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Indicadores em tempo real
        </h2>

        <dl className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          {metricRows.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="group flex flex-col justify-between gap-2 px-4 py-4 transition-colors hover:bg-[var(--color-surface-card)] sm:border-r sm:border-b sm:border-[var(--color-border-subtle)]"
            >
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                  {item.label}
                </dt>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-[var(--color-text-muted)] transition-colors group-hover:text-[var(--color-brand-accent)]"
                  aria-hidden="true"
                />
              </div>
              <dd className="tabular-clinical font-mono text-2xl font-semibold text-[var(--color-brand-primary)]">
                {item.value}
              </dd>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {item.hint}
              </p>
            </Link>
          ))}
        </dl>
      </section>

      {/* Acoes rapidas contextuais conforme papel */}
      <section aria-labelledby="fluxos-heading" className="space-y-3">
        <h2
          id="fluxos-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Áreas de trabalho
        </h2>

        <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          <li className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Biblioteca e Especialidades
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Acompanhe a distribuição de rascunhos, revisões e capítulos
                publicados por especialidade.
              </p>
            </div>
            <Link
              href="/admin/biblioteca"
              className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
            >
              Abrir biblioteca
            </Link>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Fila de Revisão Clínica
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {isReviewer
                  ? "Analise capítulos submetidos, solicite correções justificadas, aprove e publique snapshots imutáveis."
                  : "Acompanhe capítulos enviados para revisão e correções solicitadas pelos revisores."}
              </p>
            </div>
            <Link
              href="/admin/revisoes"
              className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
            >
              Ver revisões ({metrics.inReview})
            </Link>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Farmacologia, Posologias e Interações
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Revise monografias, valide fontes primárias de posologias
                (pendências F-07), avalie interações (incluindo IECA + ARNI) e
                acompanhe a trilha de auditoria.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <Link
                href="/admin/medicamentos"
                className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
              >
                Abrir farmacologia
              </Link>
              <Link
                href="/admin/sus"
                className="text-xs font-medium text-[var(--color-text-secondary)] underline-offset-4 hover:text-[var(--color-brand-accent)] hover:underline"
              >
                Quarentena SUS/ANVISA
              </Link>
            </div>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Referências Científicas
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Cadastre diretrizes, PCDTs, bulas ANVISA e artigos verificáveis
                para vincular aos capítulos.
              </p>
            </div>
            <Link
              href="/admin/fontes"
              className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
            >
              Gerenciar fontes ({metrics.totalSources})
            </Link>
          </li>

          {isAdmin && (
            <li className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Administração de Usuários
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Consulte cadastros, verificação de e-mail, atuação
                  autodeclarada e gerencie papéis editoriais com auditoria.
                </p>
              </div>
              <Link
                href="/admin/usuarios"
                className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
              >
                Abrir usuários
              </Link>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
