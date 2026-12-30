import React from "react";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const metadata = {
  title: "Entrar ou Criar Conta",
};

export default function EntrarPage() {
  return (
    <ModulePlaceholderPage
      eyebrow="Acesso Gratuito"
      title="Conta e Preferências"
      description="O CLINBASE oferece consulta pública a conteúdos selecionados e cadastro gratuito para habilitar favoritos, histórico, preferências e biblioteca completa."
      statusLabel="Cadastro em implantação"
      details={[
        "Sem pagamento ou assinatura exigidos na primeira versão.",
        "Autodeclaração simples de categoria (estudante, interno, residente ou médico), sem exigência de CRM ou comprovante acadêmico e nunca apresentada como verificação profissional.",
        "Preferências salvas de tema (claro, escuro ou sistema) e localização regional (UF e município).",
      ]}
    />
  );
}
