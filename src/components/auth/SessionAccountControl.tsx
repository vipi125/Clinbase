"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, User } from "lucide-react";
import { authClient } from "@/auth/client";

interface ClientSessionUser {
  readonly id: string;
  readonly name?: string | null;
  readonly email?: string | null;
}

function getShortDisplayName(user: ClientSessionUser): string {
  const rawName = user.name?.trim();
  if (rawName) {
    const parts = rawName.split(/\s+/);
    const firstWord = parts[0];
    if (
      firstWord &&
      /^dra?\.?$/i.test(firstWord) &&
      parts[1]
    ) {
      return `${firstWord} ${parts[1]}`;
    }
    if (firstWord) return firstWord;
  }
  const emailPrefix = user.email?.split("@")[0]?.trim();
  return emailPrefix || "Conta";
}

export function SessionAccountControl() {
  const [user, setUser] = useState<ClientSessionUser | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof fetch !== "function") {
      return;
    }

    let active = true;

    async function syncSession() {
      try {
        const response = await fetch("/api/auth/get-session", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!active || !response.ok) {
          if (active) setUser(null);
          return;
        }
        const data = (await response.json()) as {
          user?: ClientSessionUser | null;
        } | null;
        if (active) {
          setUser(data?.user?.id ? data.user : null);
        }
      } catch {
        // Silencioso para visitantes anonimos ou ambiente sem banco conectado
        if (active) setUser(null);
      }
    }

    void syncSession();

    const handleAuthChanged = () => {
      void syncSession();
    };
    window.addEventListener("clinbase:auth-changed", handleAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("clinbase:auth-changed", handleAuthChanged);
    };
  }, []);

  async function handleQuickSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      setUser(null);
      window.dispatchEvent(new Event("clinbase:auth-changed"));
      window.location.assign("/entrar");
    } catch {
      setSigningOut(false);
    }
  }

  if (!user) {
    return (
      <Link
        href="/entrar"
        aria-label="Entrar ou criar conta gratuita"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)] sm:px-3"
      >
        <User
          className="h-3.5 w-3.5 text-[var(--color-text-secondary)]"
          aria-hidden="true"
        />
        <span className="hidden md:inline">Entrar</span>
      </Link>
    );
  }

  const label = getShortDisplayName(user);

  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/conta"
        aria-label={`Minha conta (${label})`}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-brand-accent-soft)]/60 px-2.5 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-border-strong)] sm:px-3"
      >
        <User
          className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
          aria-hidden="true"
        />
        <span className="hidden max-w-24 truncate md:inline">{label}</span>
      </Link>

      <button
        type="button"
        onClick={handleQuickSignOut}
        disabled={signingOut}
        aria-label="Encerrar sessão"
        title="Sair"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] disabled:opacity-60"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
