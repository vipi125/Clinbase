import React from "react";
import { requirePrivatePageAccess } from "@/auth/page-guard";
import { PrivateAreaUnavailable } from "@/components/auth/PrivateAreaUnavailable";
import { ProfileEditorSections } from "@/components/profile/ProfileEditorSections";
import {
  getOwnAccountProfile,
  ProfileDatabaseUnavailableError,
} from "@/services/profile";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Completar perfil",
};

export default async function CompletarPerfilPage() {
  const access = await requirePrivatePageAccess("/completar-perfil");
  if (access.status === "unavailable") {
    return <PrivateAreaUnavailable title="Completar perfil" />;
  }

  let payload;
  try {
    payload = await getOwnAccountProfile(access.actor);
  } catch (error) {
    if (error instanceof ProfileDatabaseUnavailableError) {
      return <PrivateAreaUnavailable title="Completar perfil" />;
    }
    throw error;
  }

  if (!payload) {
    return <PrivateAreaUnavailable title="Completar perfil" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-6">
      <header className="space-y-2 border-b border-[var(--color-border-subtle)] pb-6">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--color-brand-accent)] uppercase">
          Personalização Inicial · Opcional
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)] sm:text-[28px]">
          Boas-vindas ao CLINBASE
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Se desejar, informe sua localização, formação e áreas de interesse
          para adaptarmos a experiência. Todos os campos abaixo são opcionais e
          podem ser alterados a qualquer momento em Minha conta.
        </p>
      </header>

      <ProfileEditorSections
        mode="onboarding"
        initialProfile={payload.profile}
        specialties={payload.specialties}
      />
    </div>
  );
}
