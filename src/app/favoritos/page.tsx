import React from "react";
import { requirePrivatePageAccess } from "@/auth/page-guard";
import { PrivateAreaUnavailable } from "@/components/auth/PrivateAreaUnavailable";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Favoritos",
};

export default async function FavoritosPage() {
  const access = await requirePrivatePageAccess("/favoritos");

  if (access.status === "unavailable") {
    return <PrivateAreaUnavailable title="Itens Favoritos" />;
  }

  return (
    <ModulePlaceholderPage
      eyebrow="Área Autenticada · Produtividade Clínica"
      title="Itens Favoritos"
      description="Sua conta está autenticada. Assim que os conteúdos clínicos validados forem publicados, seus itens favoritos aparecerão organizados aqui."
      statusLabel="Nenhum item salvo ainda"
      details={[
        "Favoritos privados e isolados por conta, sincronizados entre desktop, tablet e celular.",
        "Recurso gratuito incluído na sua conta, sem exigência de assinatura.",
      ]}
    />
  );
}
