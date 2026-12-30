import React from "react";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const metadata = {
  title: "Prescrições Médicas",
};

export default function PrescricoesPage() {
  return (
    <ModulePlaceholderPage
      eyebrow="Módulo 03 · Prescrição Médica"
      title="Modelos de Prescrição Estruturada"
      description="Modelos organizados por condição clínica, linha terapêutica e contexto assistencial (ambulatorial, hospitalar, emergência, UTI, pediatria e especialidades)."
      plannedStage="Etapas 1.4 e 1.6 do MVP"
      details={[
        "Diferenciação explícita entre dose por administração, dose diária, dose por peso, dose máxima e unidade.",
        "Botões dedicados para copiar cada medicamento individualmente ou a prescrição completa em texto limpo.",
        "Vínculo direto com a ficha farmacológica e preservação de versões específicas no snapshot publicado.",
      ]}
    />
  );
}
