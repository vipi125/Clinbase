import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  ADMIN_ONLY_ROLES,
  getAdminUserDetail,
  requireAdminPageActor,
} from "@/services/admin";
import {
  getProfessionalCategoryLabel,
  INTERESTED_MODULE_OPTIONS,
} from "@/services/profile";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { UserRoleEditor } from "@/components/admin/UserRoleEditor";

export const dynamic = "force-dynamic";

function formatDatePtBr(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(d);
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await requireAdminPageActor(
    `/admin/usuarios/${id}`,
    ADMIN_ONLY_ROLES,
  );
  if (!access.ok) {
    return (
      <AdminAccessDenied
        title="Módulo restrito a administradores"
        description="Apenas administradores podem visualizar perfis individuais de usuários."
        backHref="/admin"
        backLabel="Voltar ao Painel Editorial"
      />
    );
  }

  const detail = await getAdminUserDetail(access.actor, id);
  if (!detail) {
    notFound();
  }

  const { user } = detail;
  const categoryLabel =
    getProfessionalCategoryLabel(user.professionalCategory) ?? "Não informada";

  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-[var(--color-border-subtle)] pb-5">
        <Link
          href="/admin/usuarios"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar para usuários
        </Link>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          {user.fullName}
        </h1>
        <p className="text-xs text-[var(--color-text-secondary)]">
          {user.email ?? "Sem e-mail registrado"} ·{" "}
          {user.emailVerified ? "E-mail verificado" : "Verificação pendente"}
        </p>
      </header>

      {/* Dados cadastrais (sem senhas, tokens ou credenciais) */}
      <dl className="grid gap-5 border-b border-[var(--color-border-subtle)] pb-6 text-xs sm:grid-cols-2">
        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Nome de exibição / Idioma
          </dt>
          <dd className="mt-1 text-sm text-[var(--color-text-primary)]">
            {user.displayName ?? "—"} · {user.preferredLanguage} ({user.countryCode})
          </dd>
        </div>

        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Categoria profissional (autodeclarada)
          </dt>
          <dd className="mt-1 text-sm text-[var(--color-text-primary)]">
            {categoryLabel}
            {user.primarySpecialtyName ? ` · ${user.primarySpecialtyName}` : ""}
          </dd>
        </div>

        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Localização padrão
          </dt>
          <dd className="mt-1 text-sm text-[var(--color-text-primary)]">
            {[user.cityName, user.stateUf].filter(Boolean).join(" / ") ||
              "Não informada"}
            {user.postalCode ? ` · CEP ${user.postalCode}` : ""}
          </dd>
        </div>

        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Datas da conta
          </dt>
          <dd className="tabular-clinical mt-1 font-mono text-xs text-[var(--color-text-secondary)]">
            Cadastro: {formatDatePtBr(user.createdAt)} · Último acesso:{" "}
            {formatDatePtBr(user.lastAccessAt)}
          </dd>
        </div>

        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Especialidades de interesse
          </dt>
          <dd className="mt-1 text-xs text-[var(--color-text-secondary)]">
            {user.specialtyInterests.length > 0
              ? user.specialtyInterests.join(", ")
              : "Nenhuma selecionada"}
          </dd>
        </div>

        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Módulos de interesse
          </dt>
          <dd className="mt-1 text-xs text-[var(--color-text-secondary)]">
            {user.interestedModules.length > 0
              ? user.interestedModules
                  .map(
                    (m) =>
                      INTERESTED_MODULE_OPTIONS.find((opt) => opt.value === m)
                        ?.label ?? m,
                  )
                  .join(", ")
              : "Nenhum selecionado"}
          </dd>
        </div>
      </dl>

      {/* Gestao auditada de papel */}
      <section className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
          Gestão de papel e permissões
        </h2>
        <p className="max-w-2xl text-xs text-[var(--color-text-secondary)]">
          Alterações de papel são gravadas na trilha imutável de auditoria. O
          banco de dados impede automaticamente o rebaixamento do último
          administrador ativo.
        </p>
        <UserRoleEditor userId={user.id} currentRole={user.role} />
      </section>

      {detail.recentAudit.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Auditoria recente desta conta
          </h2>
          <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
            {detail.recentAudit.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="font-mono text-[11px]">{entry.action}</span>
                <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                  {formatDatePtBr(entry.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
