"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookMarked,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileStack,
  LayoutDashboard,
  Pill,
  Scale,
  Users,
} from "lucide-react";
import type { AuthenticatedActorRole } from "@/db/actor";

const ROLE_LABELS: Readonly<Record<AuthenticatedActorRole, string>> = {
  reader: "Leitor",
  editor: "Editor",
  clinical_reviewer: "Revisor clínico",
  admin: "Administrador",
};

export function AdminNav({
  actorRole,
}: {
  readonly actorRole: AuthenticatedActorRole;
}) {
  const pathname = usePathname();

  const items = [
    { href: "/admin", label: "Painel", icon: LayoutDashboard, exact: true },
    {
      href: "/admin/biblioteca",
      label: "Biblioteca",
      icon: BookOpen,
      exact: true,
    },
    {
      href: "/admin/biblioteca/doencas",
      label: "Doenças",
      icon: FileStack,
      exact: false,
    },
    {
      href: "/admin/medicamentos",
      label: "Farmacologia",
      icon: Pill,
      exact: false,
    },
    {
      href: "/admin/revisoes",
      label: "Revisões",
      icon: ClipboardCheck,
      exact: false,
    },
    {
      href: "/admin/fontes",
      label: "Fontes",
      icon: BookMarked,
      exact: false,
    },
    {
      href: "/admin/evidencias",
      label: "Evidências",
      icon: Scale,
      exact: false,
    },
    {
      href: "/admin/sus",
      label: "SUS / RENAME",
      icon: Building2,
      exact: false,
    },
    {
      href: "/admin/monitoramento",
      label: "Monitoramento",
      icon: Activity,
      exact: false,
    },
    ...(actorRole === "admin"
      ? [
          {
            href: "/admin/usuarios",
            label: "Usuários",
            icon: Users,
            exact: false,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3 border-b border-[var(--color-border-subtle)] pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
            Núcleo Editorial
          </span>
          <span aria-hidden="true" className="text-xs opacity-40">
            ·
          </span>
          <span className="text-xs text-[var(--color-text-muted)]">
            Papel ativo:{" "}
            <strong className="font-medium text-[var(--color-text-primary)]">
              {ROLE_LABELS[actorRole]}
            </strong>
          </span>
        </div>

        <Link
          href="/biblioteca"
          className="text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
        >
          Ver biblioteca pública
        </Link>
      </div>

      <nav
        aria-label="Navegação administrativa"
        className="flex flex-wrap items-center gap-1"
      >
        {items.map(({ href, label, icon: Icon, exact }) => {
          const active = exact
            ? pathname === href
            : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${
                  active
                    ? "text-[var(--color-brand-accent)]"
                    : "text-[var(--color-text-muted)]"
                }`}
                aria-hidden="true"
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
