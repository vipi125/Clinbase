import React from "react";
import Link from "next/link";
import type { AuthenticatedActorRole } from "@/db/actor";
import {
  ADMIN_ONLY_ROLES,
  listAdminUsers,
  requireAdminPageActor,
} from "@/services/admin";
import { getProfessionalCategoryLabel } from "@/services/profile";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";

export const dynamic = "force-dynamic";

const ROLE_LABELS: Readonly<Record<AuthenticatedActorRole, string>> = {
  reader: "Leitor",
  editor: "Editor",
  clinical_reviewer: "Revisor clínico",
  admin: "Administrador",
};

function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    role?: string;
    professionalCategory?: string;
    emailVerified?: string;
    stateUf?: string;
  }>;
}) {
  const access = await requireAdminPageActor(
    "/admin/usuarios",
    ADMIN_ONLY_ROLES,
  );
  if (!access.ok) {
    return (
      <AdminAccessDenied
        title="Módulo restrito a administradores"
        description="Em conformidade com a LGPD e o princípio do menor privilégio, a administração de usuários e dados cadastrais é acessível exclusivamente a administradores."
        backHref="/admin"
        backLabel="Voltar ao Painel Editorial"
      />
    );
  }

  const sp = await searchParams;
  const roleFilter =
    sp.role === "reader" ||
    sp.role === "editor" ||
    sp.role === "clinical_reviewer" ||
    sp.role === "admin"
      ? sp.role
      : undefined;
  const emailFilter =
    sp.emailVerified === "verified" || sp.emailVerified === "pending"
      ? sp.emailVerified
      : undefined;

  const { stats, users } = await listAdminUsers(access.actor, {
    query: sp.q || undefined,
    role: roleFilter,
    professionalCategory: sp.professionalCategory || undefined,
    emailVerified: emailFilter,
    stateUf: sp.stateUf || undefined,
  });

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Administração de Usuários
        </h1>
        <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Visão exclusiva de administradores sob LGPD e menor privilégio. Nenhum
          token, senha ou credencial é exibido; exportação em massa permanece
          desabilitada.
        </p>
      </header>

      {/* Indicadores reais de usuarios */}
      <dl className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3.5">
          <dt className="text-xs text-[var(--color-text-secondary)]">
            Total de usuários
          </dt>
          <dd className="tabular-clinical mt-1 font-mono text-xl font-semibold text-[var(--color-brand-primary)]">
            {stats.totalUsers}
          </dd>
        </div>
        <div className="px-4 py-3.5">
          <dt className="text-xs text-[var(--color-text-secondary)]">
            Cadastros recentes (7 dias)
          </dt>
          <dd className="tabular-clinical mt-1 font-mono text-xl font-semibold text-[var(--color-brand-primary)]">
            {stats.recentSignups7d}
          </dd>
        </div>
        <div className="px-4 py-3.5">
          <dt className="text-xs text-[var(--color-text-secondary)]">
            E-mails verificados
          </dt>
          <dd className="tabular-clinical mt-1 font-mono text-xl font-semibold text-[var(--color-brand-accent-foreground)]">
            {stats.verifiedEmails}
          </dd>
        </div>
        <div className="px-4 py-3.5">
          <dt className="text-xs text-[var(--color-text-secondary)]">
            Verificação pendente
          </dt>
          <dd className="tabular-clinical mt-1 font-mono text-xl font-semibold text-[var(--color-text-primary)]">
            {stats.pendingEmails}
          </dd>
        </div>
      </dl>

      {/* Busca e filtros */}
      <form
        method="GET"
        className="grid gap-3 border-b border-[var(--color-border-subtle)] pb-4 sm:grid-cols-6"
      >
        <input
          type="search"
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Buscar nome, e-mail ou município..."
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
        />

        <select
          name="role"
          defaultValue={roleFilter ?? ""}
          aria-label="Filtrar por papel"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
        >
          <option value="">Todos os papéis</option>
          <option value="reader">Leitor</option>
          <option value="editor">Editor</option>
          <option value="clinical_reviewer">Revisor clínico</option>
          <option value="admin">Administrador</option>
        </select>

        <select
          name="emailVerified"
          defaultValue={emailFilter ?? ""}
          aria-label="Filtrar por status de e-mail"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
        >
          <option value="">E-mail (todos)</option>
          <option value="verified">Verificado</option>
          <option value="pending">Pendente</option>
        </select>

        <input
          type="text"
          name="stateUf"
          maxLength={2}
          defaultValue={sp.stateUf ?? ""}
          placeholder="UF (ex.: RS)"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 font-mono text-xs uppercase"
        />

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-md bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
          >
            Filtrar
          </button>
          {(sp.q || roleFilter || emailFilter || sp.stateUf) && (
            <Link
              href="/admin/usuarios"
              className="text-xs text-[var(--color-text-secondary)] underline"
            >
              Limpar
            </Link>
          )}
        </div>
      </form>

      {/* Tabela de usuarios */}
      {users.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Nenhum usuário corresponde aos filtros selecionados.
        </p>
      ) : (
        <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Usuário
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Papel
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Categoria / Localização
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  E-mail
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Cadastro / Último acesso
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  Perfil
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {users.map((u) => {
                const catLabel =
                  getProfessionalCategoryLabel(u.professionalCategory) ??
                  "Não informada";
                const locationLabel =
                  u.cityName || u.stateUf
                    ? [u.cityName, u.stateUf].filter(Boolean).join(" / ")
                    : "Não informada";

                return (
                  <tr
                    key={u.id}
                    className="transition-colors hover:bg-[var(--color-surface-card)]"
                  >
                    <td className="px-3 py-3">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {u.fullName}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {u.email ?? "—"}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-medium text-[var(--color-brand-primary)]">
                      {ROLE_LABELS[u.role]}
                    </td>
                    <td className="px-3 py-3 text-[var(--color-text-secondary)]">
                      <p>{catLabel}</p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {locationLabel}
                        {u.specialtyInterests.length > 0
                          ? ` · ${u.specialtyInterests.slice(0, 2).join(", ")}${
                              u.specialtyInterests.length > 2
                                ? ` (+${u.specialtyInterests.length - 2})`
                                : ""
                            }`
                          : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`text-[11px] font-medium ${
                          u.emailVerified
                            ? "text-[var(--color-brand-accent-foreground)]"
                            : "text-[var(--color-text-muted)]"
                        }`}
                      >
                        {u.emailVerified ? "Verificado" : "Pendente"}
                      </span>
                    </td>
                    <td className="tabular-clinical px-3 py-3 font-mono text-[11px] text-[var(--color-text-muted)]">
                      <p>Cad.: {formatShortDate(u.createdAt)}</p>
                      <p>Acesso: {formatShortDate(u.lastAccessAt)}</p>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Link
                        href={`/admin/usuarios/${u.id}`}
                        className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                      >
                        Ver perfil
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
