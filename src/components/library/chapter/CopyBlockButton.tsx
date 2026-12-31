"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export interface CopyBlockButtonProps {
  readonly textToCopy: string;
  readonly label?: string;
  readonly ariaLabel: string;
}

export function CopyBlockButton({
  textToCopy,
  label = "Copiar",
  ariaLabel,
}: CopyBlockButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(textToCopy);
        setStatus("copied");
      } else {
        // Fallback seguro sem bibliotecas externas
        const textarea = document.createElement("textarea");
        textarea.value = textToCopy;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(textarea);
        setStatus(ok ? "copied" : "error");
      }
    } catch {
      setStatus("error");
    }

    timerRef.current = window.setTimeout(() => {
      setStatus("idle");
      timerRef.current = null;
    }, 2000);
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={ariaLabel}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-[11px] font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]"
    >
      {status === "copied" ? (
        <Check
          className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
          aria-hidden="true"
        />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span aria-live="polite">
        {status === "copied"
          ? "Copiado"
          : status === "error"
            ? "Erro ao copiar"
            : label}
      </span>
    </button>
  );
}
