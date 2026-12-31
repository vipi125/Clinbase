import React from "react";
import Link from "next/link";
import { requirePrivatePageAccess } from "@/auth/page-guard";
import { PrivateAreaUnavailable } from "@/components/auth/PrivateAreaUnavailable";
import { SignOutButton } from "@/components/auth/SignOutButton";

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

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-6">
        <div>
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
            Sessão ativa
          </p>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)] sm:text-[28px]">
            Minha conta
          </h1>
          <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
            Gerencie seu acesso, recursos pessoais e segurança de sessão no
            CLINBASE.
          </p>
        </div>

        <SignOutButton />
      </header>

      <section
        aria-label="Resumo da conta"
        className="grid gap-6 border-b border-[var(--color-border-subtle)] pb-8 sm:grid-cols-2"
      >
        <div className="space-y-1">
          <p className="font-mono text-[11px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            Identificador da conta
          </p>
          <p className="tabular-clinical font-mono text-sm text-[var(--color-text-primary)]">
            {actor.actorId}
          </p>
        </div>

        <div className="space-y-1">
          <p className="font-mono text-[11px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            Perfil de acesso
          </p>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            {roleLabel}
          </p>
        </div>
      </section>

      <section aria-label="Recursos da conta" className="space-y-4">
        <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Áreas pessoais e segurança
        </h2>

        <div className="grid gap-4 sm:grid-cols-3">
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
