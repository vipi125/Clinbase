"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Star,
  X,
} from "lucide-react";
import { ClinbaseLogo } from "@/components/brand/ClinbaseLogo";
import { INITIAL_SPECIALTIES } from "@/domain/navigation";

const PRIMARY_NAV = [
  { href: "/", label: "Início", icon: Home },
  { href: "/biblioteca", label: "Biblioteca Clínica", icon: BookOpen },
  { href: "/medicamentos", label: "Farmacologia", icon: Pill },
  { href: "/prescricoes", label: "Prescrições", icon: FileText },
  { href: "/documentos", label: "Documentos médicos", icon: ClipboardCheck },
  { href: "/favoritos", label: "Favoritos", icon: Star },
  { href: "/historico", label: "Histórico", icon: Clock },
] as const;

export interface ClinicalSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [pilotOpen, setPilotOpen] = useState(true);
  const [expandedSpecialties, setExpandedSpecialties] = useState<
    Record<string, boolean>
  >({ cardiologia: true });
  const [otherSpecialtiesOpen, setOtherSpecialtiesOpen] = useState(false);

  const pilotSpecialties = INITIAL_SPECIALTIES.filter((s) => s.isPilot);
  const otherSpecialties = INITIAL_SPECIALTIES.filter((s) => !s.isPilot);

  function toggleSpecialty(slug: string) {
    setExpandedSpecialties((prev) => ({
      ...prev,
      [slug]: !prev[slug],
    }));
  }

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

      {/* Sumário Hierárquico de Especialidades (visível quando expandido) */}
      {!collapsed && (
        <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-4">
          <div className="px-2 pb-1.5">
            <p className="text-[11px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              Sumário
            </p>
          </div>

          {/* Grupo 1: Especialidades prioritárias */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setPilotOpen((v) => !v)}
              aria-expanded={pilotOpen}
              className="flex min-h-8 w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
            >
              <span>Especialidades-piloto ({pilotSpecialties.length})</span>
              {pilotOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              )}
            </button>

            {pilotOpen && (
              <ul className="space-y-0.5 pt-0.5 pl-0.5">
                {pilotSpecialties.map((specialty) => {
                  const hasSubtopics = Boolean(
                    specialty.plannedFocusTopics &&
                      specialty.plannedFocusTopics.length > 0,
                  );
                  const isExpanded = !!expandedSpecialties[specialty.slug];
                  const href = `/biblioteca/${specialty.slug}`;
                  const isCurrent = pathname === href;

                  return (
                    <li key={specialty.slug}>
                      <div className="flex items-center gap-0.5">
                        {hasSubtopics ? (
                          <button
                            type="button"
                            onClick={() => toggleSpecialty(specialty.slug)}
                            aria-expanded={isExpanded}
                            aria-label={`Expandir ${specialty.name}`}
                            className="inline-flex h-7 w-6 shrink-0 items-center justify-center rounded-md text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="inline-flex h-7 w-6 shrink-0 items-center justify-center"
                          >
                            <span className="h-1 w-1 rounded-full bg-[var(--color-border-strong)]" />
                          </span>
                        )}

                        <Link
                          href={href}
                          onClick={onNavigate}
                          aria-current={isCurrent ? "page" : undefined}
                          className={`flex min-h-7 flex-1 items-center rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                            isCurrent
                              ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                              : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                          }`}
                        >
                          <span className="truncate">{specialty.name}</span>
                        </Link>
                      </div>

                      {hasSubtopics &&
                        isExpanded &&
                        specialty.plannedFocusTopics && (
                          <ul className="mt-0.5 ml-3 space-y-0.5 border-l border-[var(--color-border-subtle)] pl-2.5">
                            {specialty.plannedFocusTopics.map((topic) => (
                              <li key={topic}>
                                <Link
                                  href={href}
                                  onClick={onNavigate}
                                  className="block truncate rounded-md px-2 py-1 text-[11px] text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                                >
                                  {topic}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Grupo 2: Demais especialidades cadastradas */}
          <div className="mt-3 space-y-0.5">
            <button
              type="button"
              onClick={() => setOtherSpecialtiesOpen((v) => !v)}
              aria-expanded={otherSpecialtiesOpen}
              className="flex min-h-8 w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              <span>Outras especialidades ({otherSpecialties.length})</span>
              {otherSpecialtiesOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              )}
            </button>

            {otherSpecialtiesOpen && (
              <ul className="space-y-0.5 pt-0.5 pl-2">
                {otherSpecialties.map((specialty) => {
                  const href = `/biblioteca/${specialty.slug}`;
                  const isCurrent = pathname === href;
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
}: ClinicalSidebarProps) {
  const mobileDialogRef = useRef<HTMLDialogElement>(null);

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
          <SidebarContent collapsed={collapsed} />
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
            <SidebarContent collapsed={false} onNavigate={onCloseMobile} />
          </div>
        </div>
      </dialog>
    </>
  );
}
