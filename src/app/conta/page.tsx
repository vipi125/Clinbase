import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requirePrivatePageAccess } from "@/auth/page-guard";
import { PrivateAreaUnavailable } from "@/components/auth/PrivateAreaUnavailable";
import { SignOutButton } from "@/components/auth/SignOutButton";
import {
  formatPostalCode,
  getOwnAccountProfile,
  getProfessionalCategoryLabel,
  INTERESTED_MODULE_OPTIONS,
  ProfileDatabaseUnavailableError,
} from "@/services/profile";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Minha conta",
};

const ROLE_LABELS: Readonly<Record<string, string>> = {
  reader: "Leitor",
  editor: "Editor clínico",
  clinical_reviewer: "Revisor clínico",
  admin: "Administrador",
};

export default async function ContaPage() {
  const access = await requirePrivatePageAccess("/conta");

  if (access.status === "unavailable") {
    return <PrivateAreaUnavailable title="Minha conta" />;
  }

  const { actor } = access;
  const roleLabel = ROLE_LABELS[actor.role] ?? actor.role;

  let profilePayload = null;
  try {
    profilePayload = await getOwnAccountProfile(actor);
  } catch (error) {
    if (error instanceof ProfileDatabaseUnavailableError) {
      return <PrivateAreaUnavailable title="Minha conta" />;
    }
    throw error;
  }

  const profile = profilePayload?.profile ?? null;
  const specialtiesById = new Map(
    (profilePayload?.specialties ?? []).map((sp) => [sp.id, sp.name]),
  );

  const selectedSpecialtyNames = (profile?.interestSpecialtyIds ?? [])
    .map((id) => specialtiesById.get(id))
    .filter((name): name is string => Boolean(name));

  const primarySpecialtyName = profile?.primarySpecialtyId
    ? (specialtiesById.get(profile.primarySpecialtyId) ?? null)
    : null;

  const selectedModuleLabels = (profile?.interestedModules ?? [])
    .map(
      (mod) =>
        INTERESTED_MODULE_OPTIONS.find((item) => item.value === mod)?.label,
    )
    .filter((label): label is string => Boolean(label));

  const categoryLabel = getProfessionalCategoryLabel(
    profile?.professionalCategory ?? null,
  );

  const locationSummary = profile
    ? [
        profile.neighborhood,
        profile.cityName && profile.stateUf
          ? `${profile.cityName} — ${profile.stateUf}`
          : profile.cityName || profile.stateUf,
        profile.postalCode ? `CEP ${formatPostalCode(profile.postalCode)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-6">
        <div>
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
            Sessão ativa
          </p>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)] sm:text-[28px]">
            {profile?.displayName || profile?.fullName || "Minha conta"}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
            Gerencie seu perfil, preferências de localização, áreas de interesse
            e segurança de sessão no CLINBASE.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(actor.role === "editor" ||
            actor.role === "clinical_reviewer" ||
            actor.role === "admin") && (
            <Link
              href="/admin"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
            >
              Núcleo Editorial
            </Link>
          )}
          <Link
            href="/conta/configuracoes"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
          >
            Editar perfil
          </Link>
          <SignOutButton />
        </div>
      </header>

      {/* Indicador discreto de preenchimento do perfil (sem bloqueio) */}
      {profile && (
        <section
          aria-label="Preenchimento do perfil"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-6"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <span className="tabular-clinical font-mono text-xs font-semibold text-[var(--color-brand-primary)]">
                Perfil {profile.completion.percentage}% preenchido
              </span>
              <div
                aria-hidden="true"
                className="h-1.5 w-32 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--color-brand-accent)]"
                  style={{ width: `${profile.completion.percentage}%` }}
                />
              </div>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {profile.completion.percentage < 100
                ? "Completar localização e áreas de interesse é opcional e ajuda a personalizar a experiência."
                : "Seu perfil está completo e pode ser atualizado a qualquer momento."}
            </p>
          </div>

          <Link
            href={
              profile.onboardingCompletedAt
                ? "/conta/configuracoes"
                : "/completar-perfil"
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
          >
            {profile.onboardingCompletedAt
              ? "Gerenciar configurações"
              : "Completar perfil"}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Resumo da conta e status real de verificacao de e-mail */}
      <section
        aria-label="Resumo da conta"
        className="grid gap-6 border-b border-[var(--color-border-subtle)] pb-8 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="space-y-1">
          <p className="font-mono text-[11px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            E-mail
          </p>
          <p className="truncate text-sm text-[var(--color-text-primary)]">
            {profile?.email ?? "—"}
          </p>
        </div>

        <div className="space-y-1">
          <p className="font-mono text-[11px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            Verificação de e-mail
          </p>
          {profile?.emailVerified ? (
            <p className="text-sm font-medium text-[var(--color-brand-accent-foreground)]">
              Confirmado
            </p>
          ) : (
            <div className="flex items-baseline gap-2">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                Pendente
              </p>
              <Link
                href="/verificar-email"
                className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
              >
                Verificar agora
              </Link>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <p className="font-mono text-[11px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            Perfil de acesso
          </p>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            {roleLabel}
          </p>
        </div>

        <div className="space-y-1">
          <p className="font-mono text-[11px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            Identificador da conta
          </p>
          <p className="tabular-clinical truncate font-mono text-xs text-[var(--color-text-secondary)]">
            {actor.actorId}
          </p>
        </div>
      </section>

      {/* Secoes do perfil editaveis independentemente */}
      {profile && (
        <section
          aria-label="Dados do perfil"
          className="grid gap-6 border-b border-[var(--color-border-subtle)] pb-8 md:grid-cols-2"
        >
          <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                Localização padrão
              </h2>
              <Link
                href="/conta/configuracoes?secao=localizacao"
                className="text-xs font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
              >
                Editar
              </Link>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {locationSummary ||
                "Não informada. Opcional para a biblioteca; necessária quando quiser consultar preços regionais usando sua localização padrão."}
            </p>
          </div>

          <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                Formação e atuação
              </h2>
              <Link
                href="/conta/configuracoes?secao=formacao"
                className="text-xs font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
              >
                Editar
              </Link>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {categoryLabel
                ? [
                    categoryLabel,
                    primarySpecialtyName,
                    profile.educationInstitution ||
                      profile.residencyInstitution,
                    profile.crmNumber
                      ? `CRM ${profile.crmUf ? `${profile.crmUf} ` : ""}${profile.crmNumber} (autodeclarado)`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "Não informada. Preenchimento opcional e autodeclarado."}
            </p>
          </div>

          <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4 md:col-span-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                Áreas e módulos de interesse
              </h2>
              <Link
                href="/conta/configuracoes?secao=interesses"
                className="text-xs font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
              >
                Editar
              </Link>
            </div>
            <div className="space-y-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <p>
                <span className="font-medium text-[var(--color-text-primary)]">
                  Especialidades:
                </span>{" "}
                {selectedSpecialtyNames.length > 0
                  ? selectedSpecialtyNames.join(", ")
                  : "Nenhuma selecionada ainda (todas as 18 especialidades continuam acessíveis)."}
              </p>
              <p>
                <span className="font-medium text-[var(--color-text-primary)]">
                  Módulos:
                </span>{" "}
                {selectedModuleLabels.length > 0
                  ? selectedModuleLabels.join(", ")
                  : "Nenhum selecionado ainda."}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Areas pessoais e seguranca */}
      <section aria-label="Recursos da conta" className="space-y-4">
        <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Áreas pessoais e segurança
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/conta/configuracoes"
            className="group border-t border-[var(--color-border-subtle)] pt-3 transition-colors hover:border-[var(--color-brand-accent)]"
          >
            <p className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent-foreground)]">
              Configurações do perfil
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Edite dados pessoais, CEP/município, formação e interesses por
              seção.
            </p>
          </Link>

          <Link
            href="/favoritos"
            className="group border-t border-[var(--color-border-subtle)] pt-3 transition-colors hover:border-[var(--color-brand-accent)]"
          >
            <p className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent-foreground)]">
              Itens favoritos
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Doenças, medicamentos e prescrições salvos para consulta rápida.
            </p>
          </Link>

          <Link
            href="/historico"
            className="group border-t border-[var(--color-border-subtle)] pt-3 transition-colors hover:border-[var(--color-brand-accent)]"
          >
            <p className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent-foreground)]">
              Histórico de consultas
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Retome tópicos consultados recentemente com controle de limpeza.
            </p>
          </Link>

          <Link
            href="/verificar-email"
            className="group border-t border-[var(--color-border-subtle)] pt-3 transition-colors hover:border-[var(--color-brand-accent)]"
          >
            <p className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent-foreground)]">
              Verificação de e-mail
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Confirme seu endereço de e-mail ou solicite um novo link.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
