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
      description="Fichas farmacológicas independentes e estruturadas, conectadas às doenças, protocolos, prescrições, acesso qualificado no SUS e inteligência econômica."
      plannedStage="Etapas 1.4 e 1.6 do MVP"
      details={[
        "Separação clara entre princípio ativo (DCB/genérico) e nomes comerciais.",
        "Apresentações, concentrações, posologias (adulto, pediátrica, por peso e dose máxima), ajustes renal/hepático, interações e monitoramento.",
        "Enquadramento no SUS e faixas de preços serão exibidos exclusivamente quando houver fontes confiáveis e dados reais validados.",
      ]}
    />
  );
}
