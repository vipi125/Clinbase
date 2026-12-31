import React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export interface AuthStatusBannerProps {
  readonly variant: "error" | "success" | "info";
  readonly title?: string;
  readonly message: string;
}

export function AuthStatusBanner({
  variant,
  title,
  message,
}: AuthStatusBannerProps) {
  const styles =
    variant === "error"
      ? "border-[var(--color-clinical-danger-text)]/30 bg-[var(--color-clinical-danger-bg)] text-[var(--color-clinical-danger-text)]"
      : variant === "success"
        ? "border-[var(--color-clinical-sus-basic-text)]/30 bg-[var(--color-clinical-sus-basic-bg)] text-[var(--color-clinical-sus-basic-text)]"
        : "border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] text-[var(--color-text-primary)]";

  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "success"
        ? CheckCircle2
        : Info;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed ${styles}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <p>{message}</p>
      </div>
    </div>
  );
}
