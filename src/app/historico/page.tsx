import React from "react";
import { requirePrivatePageAccess } from "@/auth/page-guard";
import { PrivateAreaUnavailable } from "@/components/auth/PrivateAreaUnavailable";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Histórico",
};

export default async function HistoricoPage() {
  const access = await requirePrivatePageAccess("/historico");

  if (access.status === "unavailable") {
    return <PrivateAreaUnavailable title="Histórico de Consultas" />;
  }

  return (
    <ModulePlaceholderPage
      eyebrow="Área Autenticada · Produtividade Clínica"
      title="Histórico de Consultas"
      description="Sua conta está autenticada. As consultas recentes a doenças, medicamentos, prescrições e documentos médicos serão registradas aqui."
      statusLabel="Nenhuma consulta registrada"
      details={[
        "Você poderá limpar o histórico da sua conta a qualquer momento (LGPD).",
        "Nenhum dado identificável de pacientes é coletado ou armazenado pelo CLINBASE.",
      ]}
    />
  );
}
