import React from "react";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const metadata = {
  title: "Entrar ou Criar Conta",
};

export default function EntrarPage() {
  return (
    <ModulePlaceholderPage
      eyebrow="Acesso Gratuito · Etapa 1.2"
      title="Autenticação e Perfil Profissional"
      description="O CLINBASE oferece consulta pública a conteúdos selecionados e cadastro gratuito para desbloquear favoritos, histórico, preferências e biblioteca completa."
      plannedStage="Etapa 1.2 (Supabase Auth + RLS + ActorContext)"
      details={[
        "Sem pagamento ou assinatura exigidos na primeira versão.",
        "Autodeclaração simples de categoria (estudante, interno, residente ou médico), sem exigência de CRM ou comprovante acadêmico e nunca apresentada como verificação profissional.",
        "Preferências salvas de tema (claro, escuro ou sistema) e região (UF/município).",
      ]}
    />
  );
}
