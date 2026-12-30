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
      description="Registro das consultas recentes do usuário autenticado para retomada ágil durante estudos ou atendimentos."
      plannedStage="Etapas 1.2 e 1.7 do MVP"
      details={[
        "Disponível exclusivamente para contas autenticadas, com controle de limpeza pelo próprio usuário (LGPD).",
        "Nenhum dado identificável de pacientes é coletado ou armazenado.",
      ]}
    />
  );
}
