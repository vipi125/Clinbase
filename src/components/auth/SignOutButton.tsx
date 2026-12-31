"use client";

import React, { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { authClient } from "@/auth/client";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface SignOutButtonProps {
  readonly compact?: boolean;
  readonly className?: string;
}

export function SignOutButton({
  compact = false,
  className = "",
}: SignOutButtonProps) {
  const [signingOut, setSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSignOut() {
    setErrorMessage(null);
    setSigningOut(true);

    try {
      await authClient.signOut();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("clinbase:auth-changed"));
        window.location.assign("/entrar");
      }
    } catch {
      setErrorMessage("Não foi possível encerrar a sessão agora. Tente novamente.");
      setSigningOut(false);
    }
  }

  return (
    <div className={compact ? "inline-flex items-center" : "space-y-3"}>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        aria-busy={signingOut}
        aria-label="Encerrar sessão"
        className={
          className ||
          "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
        }
      >
        {signingOut ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{signingOut ? "Saindo..." : "Sair"}</span>
      </button>

      {!compact && errorMessage && (
        <AuthStatusBanner variant="error" message={errorMessage} />
      )}
    </div>
  );
}
