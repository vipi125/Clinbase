"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  Home,
  Pill,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { ClinbaseLogo } from "@/components/brand/ClinbaseLogo";
import {
  INITIAL_SPECIALTIES,
  type DynamicSpecialtyNavItem,
} from "@/domain/navigation";

const PRIMARY_NAV = [
  { href: "/", label: "Início", icon: Home },
  { href: "/biblioteca", label: "Biblioteca Clínica", icon: BookOpen },
  { href: "/medicamentos", label: "Farmacologia", icon: Pill },
  { href: "/prescricoes", label: "Prescrições", icon: FileText },
  { href: "/documentos", label: "Documentos médicos", icon: ClipboardCheck },
  { href: "/evidencias", label: "Fontes e Evidências", icon: ShieldCheck },
  { href: "/favoritos", label: "Favoritos", icon: Star },
  { href: "/historico", label: "Histórico", icon: Clock },
] as const;

const FALLBACK_SPECIALTIES: readonly DynamicSpecialtyNavItem[] =
  INITIAL_SPECIALTIES.map((s) => ({
    slug: s.slug,
    name: s.name,
    publishedChapterCount: 0,
    maturity: s.maturity,
    isPilot: s.isPilot,
    plannedFocusTopics: s.plannedFocusTopics,
  }));

export interface ClinicalSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  specialties?: readonly DynamicSpecialtyNavItem[];
}

function SidebarContent({
  collapsed,
  specialties,
  onNavigate,
}: {
  collapsed: boolean;
  specialties: readonly DynamicSpecialtyNavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [publishedOpen, setPublishedOpen] = useState(true);
  const [allSpecialtiesOpen, setAllSpecialtiesOpen] = useState(false);

  const publishedSpecialties = useMemo(
    () => specialties.filter((s) => s.publishedChapterCount > 0),
    [specialties],
  );
  const curatingSpecialties = useMemo(
    () => specialties.filter((s) => s.publishedChapterCount === 0),
    [specialties],
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto px-2.5 py-3">
      {/* Navegação principal por módulos */}
      <nav aria-label="Navegação principal" className="space-y-0.5">
        {PRIMARY_NAV.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              title={collapsed ? label : undefined}
              aria-current={isActive ? "page" : undefined}
              className={`group relative flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                collapsed ? "justify-center px-2" : ""
              } ${
                isActive
                  ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {isActive && !collapsed && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-[var(--color-brand-accent)]"
                />
              )}
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? "text-[var(--color-brand-accent)]"
                    : "text-[var(--color-text-muted)] group-hover:text-[var(--color-text-primary)]"
                }`}
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">{label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Sumário Dinâmico de Especialidades (sem divisão artificial por piloto) */}
      {!collapsed && (
        <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-4">
          <div className="flex items-center justify-between px-2 pb-1.5">
            <p className="text-[11px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              Especialidades
            </p>
            <span className="tabular-clinical font-mono text-[10px] text-[var(--color-text-muted)]">
              {specialties.length}
            </span>
          </div>

          {/* Bloco 1: Especialidades que já possuem capítulos publicados */}
          {publishedSpecialties.length > 0 && (
            <div className="mb-3 space-y-0.5">
              <button
                type="button"
                onClick={() => setPublishedOpen((v) => !v)}
                aria-expanded={publishedOpen}
                className="flex min-h-8 w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
              >
                <span>
                  Com conteúdo publicado ({publishedSpecialties.length})
                </span>
                {publishedOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                )}
              </button>

              {publishedOpen && (
                <ul className="space-y-0.5 pt-0.5 pl-0.5">
                  {publishedSpecialties.map((specialty) => {
                    const href = `/biblioteca/${specialty.slug}`;
                    const isCurrent =
                      pathname === href || pathname.startsWith(`${href}/`);

                    return (
                      <li key={specialty.slug}>
                        <Link
                          href={href}
                          onClick={onNavigate}
                          aria-current={isCurrent ? "page" : undefined}
                          className={`flex min-h-7 items-center justify-between gap-2 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                            isCurrent
                              ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                              : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-brand-accent)]"
                            />
                            <span className="truncate">{specialty.name}</span>
                          </span>
                          <span className="tabular-clinical shrink-0 font-mono text-[10px] text-[var(--color-text-muted)]">
                            {specialty.publishedChapterCount}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Bloco 2: Especialidades cadastradas (todas com igual peso estrutural) */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setAllSpecialtiesOpen((v) => !v)}
              aria-expanded={allSpecialtiesOpen}
              className="flex min-h-8 w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              <span>
                {publishedSpecialties.length > 0
                  ? `Em curadoria (${curatingSpecialties.length})`
                  : `Todas cadastradas (${specialties.length})`}
              </span>
              {allSpecialtiesOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              )}
            </button>

            {allSpecialtiesOpen && (
              <ul className="space-y-0.5 pt-0.5 pl-2">
                {(publishedSpecialties.length > 0
                  ? curatingSpecialties
                  : specialties
                ).map((specialty) => {
                  const href = `/biblioteca/${specialty.slug}`;
                  const isCurrent =
                    pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <li key={specialty.slug}>
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={isCurrent ? "page" : undefined}
                        className={`block truncate rounded-md px-2 py-1 text-xs transition-colors ${
                          isCurrent
                            ? "bg-[var(--color-brand-accent-soft)] font-medium text-[var(--color-brand-primary)]"
                            : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                        }`}
                      >
                        {specialty.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ClinicalSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  specialties,
}: ClinicalSidebarProps) {
  const mobileDialogRef = useRef<HTMLDialogElement>(null);
  const effectiveSpecialties =
    specialties && specialties.length > 0 ? specialties : FALLBACK_SPECIALTIES;

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;

    if (mobileOpen) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [mobileOpen]);

  function handleMobileBackdropClick(
    event: React.PointerEvent<HTMLDialogElement>,
  ) {
    if (event.target === mobileDialogRef.current) {
      onCloseMobile();
    }
  }

  return (
    <>
      {/* Desktop: Sumário lateral permanente e recolhível */}
      <aside
        aria-label="Sumário lateral do CLINBASE"
        className={`hidden shrink-0 border-r border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] transition-[width] duration-200 lg:block ${
          collapsed ? "w-16" : "w-68"
        }`}
      >
        <div className="sticky top-14 h-[calc(100svh-3.5rem)]">
          <SidebarContent
            collapsed={collapsed}
            specialties={effectiveSpecialties}
          />
        </div>
      </aside>

      {/* Tablet e Celular: Drawer modal nativo (<dialog>) */}
      <dialog
        ref={mobileDialogRef}
        aria-label="Menu de navegação do CLINBASE"
        onClose={onCloseMobile}
        onPointerDown={handleMobileBackdropClick}
        {...({ closedby: "any" } as Record<string, string>)}
        className="clinbase-dialog fixed inset-0 m-0 h-svh w-screen bg-transparent lg:hidden"
      >
        <div className="flex h-svh w-[min(300px,84vw)] flex-col border-r border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] shadow-2xl">
          <div className="flex h-14 items-center justify-between border-b border-[var(--color-border-subtle)] px-4">
            <Link href="/" onClick={onCloseMobile}>
              <ClinbaseLogo variant="compact" />
            </Link>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fechar menu de navegação"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <SidebarContent
              collapsed={false}
              specialties={effectiveSpecialties}
              onNavigate={onCloseMobile}
            />
          </div>
        </div>
      </dialog>
    </>
  );
}
