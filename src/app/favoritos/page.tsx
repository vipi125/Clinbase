import React from "react";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const metadata = {
  title: "Favoritos",
};

export default function FavoritosPage() {
  return (
    <ModulePlaceholderPage
      eyebrow="Produtividade Clínica"
      title="Itens Favoritos"
      description="Acesso rápido às doenças, medicamentos e prescrições salvos pelo usuário autenticado."
      plannedStage="Etapas 1.2 e 1.7 do MVP"
      details={[
        "Recurso gratuito disponível mediante cadastro e login (sem exigência de pagamento ou assinatura no MVP).",
        "Isolamento por titular garantido por ActorContext no servidor e políticas RLS no Supabase.",
      ]}
    />
  );
}
