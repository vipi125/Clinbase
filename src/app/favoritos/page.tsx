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
      description="Acesso rápido às doenças, medicamentos, prescrições e documentos médicos salvos na sua conta."
      statusLabel="Disponível em breve"
      details={[
        "Recurso gratuito disponível mediante cadastro e login, sem exigência de assinatura.",
        "Favoritos privados e isolados por conta, sincronizados entre desktop, tablet e celular.",
      ]}
    />
  );
}
