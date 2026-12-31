import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePrivatePageAccess } from "@/auth/page-guard";
import { PrivateAreaUnavailable } from "@/components/auth/PrivateAreaUnavailable";
import {
  ProfileEditorSections,
  type ProfileSectionKey,
} from "@/components/profile/ProfileEditorSections";
import {
  getOwnAccountProfile,
  ProfileDatabaseUnavailableError,
} from "@/services/profile";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Configurações da conta",
};

const VALID_SECTIONS = new Set<ProfileSectionKey>([
  "pessoais",
  "localizacao",
  "formacao",
  "interesses",
]);

export default async function ContaConfiguracoesPage({
  searchParams,
}: {
  searchParams?: Promise<{ readonly secao?: string | string[] }>;
}) {
  const access = await requirePrivatePageAccess("/conta/configuracoes");
  if (access.status === "unavailable") {
    return <PrivateAreaUnavailable title="Configurações da conta" />;
  }

  const params = searchParams ? await searchParams : undefined;
  const rawSection = Array.isArray(params?.secao)
    ? params?.secao[0]
    : params?.secao;
  const initialSection: ProfileSectionKey =
    rawSection && VALID_SECTIONS.has(rawSection as ProfileSectionKey)
      ? (rawSection as ProfileSectionKey)
      : "pessoais";

  let payload;
  try {
    payload = await getOwnAccountProfile(access.actor);
  } catch (error) {
    if (error instanceof ProfileDatabaseUnavailableError) {
      return <PrivateAreaUnavailable title="Configurações da conta" />;
    }
    throw error;
  }

  if (!payload) {
    return <PrivateAreaUnavailable title="Configurações da conta" />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-6">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <Link
          href="/conta"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Minha conta
        </Link>
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)] sm:text-[28px]">
            Configurações do perfil
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Atualize cada seção de forma independente. Seus dados de perfil são
            privados e nunca são compartilhados com outros usuários.
          </p>
        </div>
      </header>

      <ProfileEditorSections
        mode="settings"
        initialProfile={payload.profile}
        specialties={payload.specialties}
        initialSection={initialSection}
      />
    </div>
  );
}
