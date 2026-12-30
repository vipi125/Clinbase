import React from "react";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const metadata = {
  title: "Histórico",
};

export default function HistoricoPage() {
  return (
    <ModulePlaceholderPage
      eyebrow="Produtividade Clínica"
      title="Histórico de Consultas"
      description="Registro das consultas recentes da sua conta para retomada ágil durante estudos ou atendimentos."
      statusLabel="Disponível em breve"
      details={[
        "Disponível para contas autenticadas, com opção de limpeza do histórico a qualquer momento (LGPD).",
        "Nenhum dado identificável de pacientes é coletado ou armazenado pelo CLINBASE.",
      ]}
    />
  );
}
