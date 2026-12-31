import React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function AdminAccessDenied({
  title = "Acesso restrito ao Núcleo Editorial",
  description = "Sua conta atual não possui permissão para acessar esta área administrativa. O acesso é controlado no servidor de acordo com o papel atribuído ao seu perfil.",
  backHref = "/biblioteca",
  backLabel = "Voltar para a Biblioteca Clínica",
}: {
  readonly title?: string;
  readonly description?: string;
  readonly backHref?: string;
  readonly backLabel?: string;
}) {
  return (
    <div className="mx-auto max-w-xl space-y-6 py-8">
      <header className="space-y-2 border-b border-[var(--color-border-subtle)] pb-4">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Acesso restrito · 403
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-[var(--color-brand-primary)]">
          {title}
        </h1>
      </header>

      <section
        role="alert"
        className="flex items-start gap-3 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-4 text-xs leading-relaxed text-[var(--color-text-secondary)]"
      >
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
          aria-hidden="true"
        />
        <p>{description}</p>
      </section>

      <Link
        href={backHref}
        className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
      >
        {backLabel}
      </Link>
    </div>
  );
}
