"use client";

import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";

export interface AuthFieldProps {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly type: "text" | "email" | "password";
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur?: () => void;
  readonly autoComplete: string;
  readonly enterKeyHint?: "next" | "done" | "go" | "send";
  readonly required?: boolean;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly spellCheck?: boolean;
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string | null;
  readonly disabled?: boolean;
}

export function AuthField({
  id,
  name,
  label,
  type,
  value,
  onChange,
  onBlur,
  autoComplete,
  enterKeyHint,
  required = true,
  minLength,
  maxLength,
  spellCheck,
  placeholder,
  hint,
  error,
  disabled = false,
}: AuthFieldProps) {
  const [passwordVisible, setPasswordVisible] = useState(false);

  const isPassword = type === "password";
  const resolvedType = isPassword && passwordVisible ? "text" : type;
  const hasError = Boolean(error);

  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = hasError ? `${id}-error` : undefined;
  const describedBy =
    [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-[13px] font-medium text-[var(--color-text-primary)]"
      >
        {label}
      </label>

      {/* Dica posicionada acima do campo para não ser encoberta pelo teclado mobile ou autofill */}
      {hint && (
        <p
          id={hintId}
          className="text-xs leading-normal text-[var(--color-text-muted)]"
        >
          {hint}
        </p>
      )}

      <div className="relative">
        <input
          id={id}
          name={name}
          type={resolvedType}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          enterKeyHint={enterKeyHint}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          spellCheck={spellCheck}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={hasError ? "true" : "false"}
          aria-describedby={describedBy}
          className={`block h-11 w-full rounded-lg border bg-[var(--color-surface-card)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]/75 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            isPassword ? "pr-11" : ""
          } ${
            hasError
              ? "border-[var(--color-clinical-danger-text)] bg-[var(--color-clinical-danger-bg)]/35"
              : "border-[var(--color-border-strong)] hover:border-[var(--color-brand-primary-muted)] focus:border-[var(--color-brand-accent)]"
          }`}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setPasswordVisible((prev) => !prev)}
            disabled={disabled}
            aria-label={passwordVisible ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={passwordVisible}
            className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] disabled:pointer-events-none"
          >
            {passwordVisible ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {hasError && (
        <p
          id={errorId}
          className="flex items-start gap-1.5 text-xs leading-normal text-[var(--color-clinical-danger-text)]"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
