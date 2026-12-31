import React from "react";
import Link from "next/link";

export type AuthFlowId =
  | "entrar"
  | "cadastro"
  | "recuperar-senha"
  | "redefinir-senha"
  | "verificar-email";

const AUTH_FLOW_LINKS: ReadonlyArray<{
  readonly id: AuthFlowId;
  readonly href: string;
  readonly label: string;
}> = [
  { id: "entrar", href: "/entrar", label: "Entrar na conta" },
  { id: "cadastro", href: "/cadastro", label: "Criar conta gratuita" },
  {
    id: "recuperar-senha",
    href: "/recuperar-senha",
    label: "Recuperar senha",
  },
  {
    id: "verificar-email",
    href: "/verificar-email",
    label: "Verificar e-mail",
  },
];

export interface AuthPageFrameProps {
  readonly activeFlow: AuthFlowId;
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly children: React.ReactNode;
}

export function AuthPageFrame({
  activeFlow,
  eyebrow,
  title,
  description,
  children,
}: AuthPageFrameProps) {
  return (
    <div className="mx-auto max-w-4xl">
      {/* Cabeçalho editorial limpo (sem caixa decorativa) */}
      <header className="border-b border-[var(--color-border-subtle)] pb-6">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)] sm:text-[28px]">
          {title}
        </h1>
        <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {description}
        </p>
      </header>

      {/* Corpo em duas colunas no desktop; formulário sempre primeiro no mobile */}
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
        <section aria-label={title} className="min-w-0">
          {children}
        </section>

        <aside
          aria-label="Informações da conta CLINBASE"
          className="border-t border-[var(--color-border-subtle)] pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10"
        >
          <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Acesso e governança
          </h2>

          <ul className="mt-4 space-y-3.5 text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
            <li className="border-l-2 border-[var(--color-border-strong)] pl-3">
              <strong className="font-medium text-[var(--color-text-primary)]">
                Cadastro gratuito.
              </strong>{" "}
              A consulta a conteúdos abertos independe de login; a conta habilita
              favoritos, histórico e preferências pessoais.
            </li>
            <li className="border-l-2 border-[var(--color-border-strong)] pl-3">
              <strong className="font-medium text-[var(--color-text-primary)]">
                Sem exigência de CRM no cadastro.
              </strong>{" "}
              A categoria profissional é autodeclarada e nunca apresentada como
              verificação de registro profissional.
            </li>
            <li className="border-l-2 border-[var(--color-border-strong)] pl-3">
              <strong className="font-medium text-[var(--color-text-primary)]">
                Nenhum dado de paciente.
              </strong>{" "}
              O CLINBASE é uma plataforma de referência clínica e não armazena
              prontuários ou dados identificáveis de pacientes.
            </li>
          </ul>

          <nav
            aria-label="Fluxos de conta"
            className="mt-8 border-t border-[var(--color-border-subtle)] pt-5"
          >
            <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              Opções de acesso
            </p>
            <ul className="mt-3 space-y-1.5">
              {AUTH_FLOW_LINKS.map((item) => {
                const isCurrent = item.id === activeFlow;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`inline-flex items-center gap-2 text-[13px] transition-colors ${
                        isCurrent
                          ? "font-semibold text-[var(--color-brand-primary)]"
                          : "text-[var(--color-text-secondary)] hover:text-[var(--color-brand-accent)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          isCurrent
                            ? "bg-[var(--color-brand-accent)]"
                            : "bg-[var(--color-border-strong)]"
                        }`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>
      </div>
    </div>
  );
}
