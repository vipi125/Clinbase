import React from "react";
import { ModulePlaceholderPage } from "@/components/clinical/ModulePlaceholderPage";

export const metadata = {
  title: "Farmacologia",
};

export default function MedicamentosPage() {
  return (
    <ModulePlaceholderPage
      eyebrow="Módulo 02 · Farmacologia"
      title="Catálogo Farmacológico"
      description="Fichas farmacológicas independentes e estruturadas, conectadas às doenças, protocolos, prescrições, requisitos de receituário, acesso qualificado no SUS e inteligência econômica."
      statusLabel="Em curadoria editorial"
      details={[
        "Separação clara entre princípio ativo (DCB/genérico) e nomes comerciais.",
        "Apresentações, concentrações, posologias (adulto, pediátrica, por peso e dose máxima), ajustes renal/hepático, interações e monitoramento.",
        "Requisitos de prescrição e dispensação (tipo de receituário, vias, retenção, validade, limite de quantidade e modelos oficiais vigentes).",
        "Enquadramento no SUS e faixas de preços exibidos exclusivamente quando houver fontes confiáveis e dados reais validados.",
      ]}
    />
  );
}
