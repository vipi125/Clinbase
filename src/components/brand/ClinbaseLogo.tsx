import React from "react";

export interface ClinbaseLogoProps {
  variant?: "full" | "compact" | "mark";
  className?: string;
}

/**
 * Direção Visual Proposta A (refinável):
 * Símbolo geométrico modular inspirado em camadas/blocos estruturados de conhecimento
 * + wordmark CLINBASE sempre em caixa alta com tracking editorial.
 */
export function ClinbaseLogo({
  variant = "full",
  className = "",
}: ClinbaseLogoProps) {
  const iconClass =
    variant === "mark"
      ? "h-7 w-7 shrink-0"
      : variant === "compact"
        ? "h-5 w-5 shrink-0"
        : "h-5 w-5 shrink-0 sm:h-6 sm:w-6";

  return (
    <span
      className={`inline-flex items-center gap-2 select-none sm:gap-2.5 ${className}`}
      aria-label="CLINBASE"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={iconClass}
      >
        <rect
          x="3"
          y="4"
          width="26"
          height="6"
          rx="2"
          fill="var(--color-brand-primary)"
        />
        <rect
          x="3"
          y="13"
          width="16"
          height="6"
          rx="2"
          fill="var(--color-brand-primary)"
          opacity="0.88"
        />
        <rect
          x="22"
          y="13"
          width="7"
          height="6"
          rx="2"
          fill="var(--color-brand-accent)"
        />
        <rect
          x="3"
          y="22"
          width="26"
          height="6"
          rx="2"
          fill="var(--color-brand-primary)"
        />
      </svg>

      {variant !== "mark" && (
        <span
          className={`font-[family-name:var(--font-display)] tracking-[0.09em] leading-none text-[var(--color-brand-primary)] ${
            variant === "compact"
              ? "text-[14px]"
              : "text-[14px] sm:text-[17px]"
          }`}
        >
          <span className="font-bold">CLIN</span>
          <span className="font-medium opacity-90">BASE</span>
        </span>
      )}
    </span>
  );
}
