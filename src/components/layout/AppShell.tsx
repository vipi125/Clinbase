"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { ClinbaseLogo } from "@/components/brand/ClinbaseLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { ClinicalSidebar } from "@/components/layout/ClinicalSidebar";
import { GlobalSearchDialog } from "@/components/layout/GlobalSearchDialog";
import { ClinicalDisclaimer } from "@/components/layout/ClinicalDisclaimer";
import { SessionAccountControl } from "@/components/auth/SessionAccountControl";
import type { DynamicSpecialtyNavItem } from "@/domain/navigation";

export interface AppShellProps {
  children: React.ReactNode;
  initialSpecialties?: readonly DynamicSpecialtyNavItem[];
}

interface OverviewApiResponse {
  readonly status?: "ok" | "unavailable";
  readonly specialties?: readonly DynamicSpecialtyNavItem[];
}

export function AppShell({ children, initialSpecialties }: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [dynamicSpecialties, setDynamicSpecialties] = useState<
    readonly DynamicSpecialtyNavItem[] | undefined
  >(initialSpecialties);

  // Hidrata especialidades ativas e contagem real de capítulos publicados a partir do PostgreSQL
  // sem bloquear rotas estáticas e com degradação silenciosa quando offline/JSDOM.
  useEffect(() => {
    if (initialSpecialties && initialSpecialties.length > 0) {
      setDynamicSpecialties(initialSpecialties);
      return;
    }
    if (typeof fetch !== "function") return;

    const controller = new AbortController();
    fetch("/api/library/overview", { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<OverviewApiResponse>) : null))
      .then((data) => {
        if (
          data?.status === "ok" &&
          Array.isArray(data.specialties) &&
          data.specialties.length > 0
        ) {
          setDynamicSpecialties(data.specialties);
        }
      })
      .catch(() => {
        // Fallback gracioso para estrutura taxonômica local quando offline ou em testes isolados
      });

    return () => {
      controller.abort();
    };
  }, [initialSpecialties]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }

    function handleCustomOpenSearch() {
      setSearchOpen(true);
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("clinbase:open-search", handleCustomOpenSearch);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(
        "clinbase:open-search",
        handleCustomOpenSearch,
      );
    };
  }, []);

  return (
    <div className="flex min-h-svh flex-col bg-[var(--color-surface-canvas)] text-[var(--color-text-primary)]">
      {/* Barra Superior Fixa (56px) */}
      <header className="sticky top-0 z-30 flex h-14 w-full max-w-full items-center justify-between gap-1.5 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-card)]/95 px-2.5 backdrop-blur-sm sm:gap-3 sm:px-4">
        {/* Esquerda: Controle do sumário + Marca CLINBASE (Proposta A) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir sumário lateral"
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={
              sidebarCollapsed
                ? "Expandir sumário lateral"
                : "Recolher sumário lateral"
            }
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? "Expandir sumário" : "Recolher sumário"}
            className="hidden h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <Link
            href="/"
            className="inline-flex shrink-0 items-center rounded-lg px-1 py-1"
          >
            <ClinbaseLogo variant="full" />
          </Link>
        </div>

        {/* Centro: Gatilho da Busca Global (compacto no mobile, barra completa em sm+) */}
        <div className="flex min-w-0 flex-1 items-center justify-end sm:justify-center">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Abrir busca global (Ctrl+K)"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] sm:flex sm:w-full sm:min-w-0 sm:max-w-lg sm:justify-between sm:gap-2 sm:px-3 sm:text-left sm:text-[13px] sm:text-[var(--color-text-muted)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Search
                className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <span className="hidden truncate sm:inline">
                Buscar doenças, fármacos, princípios ativos ou siglas...
              </span>
            </span>
            <kbd className="tabular-clinical hidden shrink-0 rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--color-text-muted)] md:inline-block">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Direita: Tema Claro/Escuro/Sistema + Acesso de Conta */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <SessionAccountControl />
        </div>
      </header>

      {/* Corpo principal: Sumário Lateral + Área Central */}
      <div className="flex flex-1">
        <ClinicalSidebar
          collapsed={sidebarCollapsed}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          specialties={dynamicSpecialties}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <main
            id="conteudo-principal"
            className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10"
          >
            {children}
          </main>

          <ClinicalDisclaimer />
        </div>
      </div>

      {/* Modal Nativo de Busca Global */}
      <GlobalSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        specialties={dynamicSpecialties}
      />
    </div>
  );
}
