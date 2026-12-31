"use client";

import React, { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

const THEME_OPTIONS = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
] as const;

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeTheme = mounted ? (theme ?? "system") : "system";
  const isEffectiveDark = mounted && (resolvedTheme ?? theme) === "dark";

  function handleCompactToggle() {
    setTheme(isEffectiveDark ? "light" : "dark");
  }

  return (
    <>
      {/* Mobile (<640px): botão único compacto para evitar colisão no cabeçalho autenticado */}
      <button
        type="button"
        onClick={handleCompactToggle}
        aria-label={
          isEffectiveDark
            ? "Alternar para tema claro"
            : "Alternar para tema escuro"
        }
        title={isEffectiveDark ? "Mudar para tema claro" : "Mudar para tema escuro"}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] sm:hidden"
      >
        {isEffectiveDark ? (
          <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {/* Tablet e Desktop (>=640px): seletor completo Claro / Escuro / Sistema */}
      <div
        role="group"
        aria-label="Selecionar tema de aparência"
        className="hidden items-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] p-0.5 sm:inline-flex"
      >
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const isActive = activeTheme === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-pressed={isActive}
              aria-label={`Tema ${label}`}
              title={`Tema ${label}`}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md text-xs font-medium transition-colors sm:w-auto sm:gap-1.5 sm:px-2.5 ${
                isActive
                  ? "bg-[var(--color-surface-card)] text-[var(--color-brand-primary)] shadow-xs ring-1 ring-[var(--color-border-subtle)]"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">{label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
