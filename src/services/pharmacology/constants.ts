export const PHARMACOLOGY_MATCH_CONFIDENCE_LABELS: Readonly<
  Record<string, string>
> = {
  official_id_confirmed: "Confirmado por identificador oficial (ANVISA/CMED)",
  strong_documentary_match: "Correspondência documental forte",
  probable_text_match: "Correspondência textual provável",
  unconfirmed: "Não confirmado",
  conflicting: "Conflitante (quarentena)",
};

export const PHARMACOLOGY_IDENTITY_CLASSIFICATION_LABELS: Readonly<
  Record<string, string>
> = {
  official_dcb_confirmed: "DCB oficial confirmada (ANVISA/Farmacopeia)",
  official_rename_name: "Denominação oficial RENAME 2024 (MS)",
  official_anvisa_name: "Denominação em registro ANVISA (sem lista DCB independente)",
  documentary_match: "Correspondência documental forte",
  probable_match: "Correspondência provável",
  unverified: "Sem confirmação independente",
  conflicting: "Divergente entre fontes (em auditoria)",
};

export const PHARMACOLOGY_QUARANTINE_STATUS_LABELS: Readonly<
  Record<string, string>
> = {
  none: "Regular",
  quarantined: "Em quarentena (bloqueado no catálogo público)",
  resolved_confirmed: "Conflito auditado e confirmado",
  resolved_rejected: "Conflito auditado e rejeitado",
};

export const MONOGRAPH_WORKFLOW_STAGE_LABELS: Readonly<
  Record<string, string>
> = {
  draft: "Rascunho editorial (não publicado)",
  in_review: "Em revisão clínica",
  changes_requested: "Ajustes solicitados",
  approved: "Aprovada (aguardando publicação)",
  published: "Publicada e revisada clinicamente",
  superseded: "Substituída por versão posterior",
};

export const THERAPEUTIC_GOAL_LABELS: Readonly<Record<string, string>> = {
  treatment: "Tratamento",
  prophylaxis: "Profilaxia",
  loading: "Dose de ataque",
  maintenance: "Manutenção",
  rescue: "Resgate",
  tapering: "Desmame",
  continuous: "Uso contínuo",
  fixed_duration: "Tempo determinado",
};

export const DOSAGE_POPULATION_LABELS: Readonly<Record<string, string>> = {
  adult: "Adultos",
  pediatric: "Pediatria",
  neonatal: "Neonatologia",
  elderly: "Idosos",
  pregnant: "Gestação / Lactação",
  special: "População especial",
};

export const INTERACTION_SEVERITY_LABELS: Readonly<Record<string, string>> = {
  contraindicated: "Contraindicada",
  major: "Maior (alto risco)",
  moderate: "Moderada",
  minor: "Menor",
};

export const INTERACTION_EVIDENCE_LEVEL_LABELS: Readonly<
  Record<string, string>
> = {
  confirmed: "Interação comprovada",
  potential: "Interação potencial",
  theoretical: "Interação teórica",
  insufficient_data: "Ausência de dados suficientes",
};

export const SUS_ACCESS_COMPONENT_LABELS: Readonly<Record<string, string>> = {
  cbaf_atencao_basica: "CBAF — Componente Básico (Atenção Primária / UBS)",
  cesaf_estrategico: "CESAF — Componente Estratégico",
  ceaf_especializado: "CEAF — Componente Especializado (PCDT / LME)",
  hospitalar_sus: "Componente Hospitalar / Urgência SUS",
  not_incorporated_sus: "Não incorporado ao SUS",
  commercial_only: "Acesso predominante em rede privada / comercial",
};

export const CLINICAL_REVIEW_STATUS_LABELS: Readonly<Record<string, string>> = {
  unreviewed_regulatory_only:
    "Dado regulatório oficial — sem revisão posológica/clínica da CLINBASE",
  in_editorial_review: "Em revisão clínica editorial",
  clinically_reviewed: "Revisado clinicamente por profissional habilitado",
};

export const HIGH_RISK_MEDICATION_PATTERNS: readonly {
  readonly category: string;
  readonly pattern: RegExp;
}[] = [
  {
    category: "Anticoagulante / Antitrombótico de alto risco",
    pattern:
      /\b(?:varfarina|enoxaparina|heparina|rivaroxabana|apixabana|dabigatrana|edoxabana|fondaparinux)\b/i,
  },
  {
    category: "Insulina / Hipoglicemiante de alto risco",
    pattern: /\b(?:insulina|glibenclamida|glimepirida|gliclazida)\b/i,
  },
  {
    category: "Opioide / Analgésico de controle especial",
    pattern:
      /\b(?:morfina|fentanila|fentanil|oxicodona|metadona|tramadol|codeina|remifentanila|sufentanila|petidina)\b/i,
  },
  {
    category: "Bloqueador neuromuscular / Anestésico de alta vigilância",
    pattern:
      /\b(?:rocuronio|suxametonio|succinilcolina|atracurio|cisatracurio|vecuronio|propofol|etomidato|cetamina|midazolam)\b/i,
  },
  {
    category: "Antimicrobiano sob controle de prescrição (RDC 471/2021)",
    pattern:
      /\b(?:amoxicilina|azitromicina|ceftriaxona|cefuroxima|cefalexina|ciprofloxacino|levofloxacino|moxifloxacino|claritromicina|doxiciclina|clindamicina|vancomicina|meropenem|piperacilina|metronidazol|nitrofurantoina|sulfametoxazol)\b/i,
  },
  {
    category: "Medicamento de margem terapêutica estreita / alto risco",
    pattern:
      /\b(?:digoxina|amiodarona|litio|fenitoina|carbamazepina|acido valproico|valproato|metotrexato|cloreto de potassio|noradrenalina|norepinefrina|adrenalina|epinefrina)\b/i,
  },
];

export function detectHighRiskCategory(
  normalizedIngredientName: string,
): { readonly isHighRisk: boolean; readonly category: string | null } {
  for (const rule of HIGH_RISK_MEDICATION_PATTERNS) {
    if (rule.pattern.test(normalizedIngredientName)) {
      return { isHighRisk: true, category: rule.category };
    }
  }
  return { isHighRisk: false, category: null };
}

export function classifyStripeDispensingGuidance(
  stripe: string | null | undefined,
  dispensingRestriction: string | null | undefined,
  hospitalRestricted: boolean,
): {
  readonly requiresSpecialNotice: boolean;
  readonly severity: "high" | "moderate" | "info";
  readonly label: string;
  readonly guidance: string;
} {
  const combined = `${stripe ?? ""} ${dispensingRestriction ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (hospitalRestricted) {
    return {
      requiresSpecialNotice: true,
      severity: "high",
      label: "Uso restrito a hospitais (ANVISA/CMED)",
      guidance:
        "Registro oficial indica restrição hospitalar. Não deve ser prescrito para dispensação ambulatorial comum sem verificação regulatória.",
    };
  }

  if (combined.includes("tarja preta") || combined.includes("notificacao")) {
    return {
      requiresSpecialNotice: true,
      severity: "high",
      label: "Controle especial / Tarja Preta (ANVISA)",
      guidance:
        "Exige notificação de receita oficial controlada (Portaria SVS/MS nº 344/1998 e atualizações ANVISA). A CLINBASE não emite nem substitui formulários oficiais controlados ou assinatura digital.",
    };
  }

  if (
    combined.includes("sob restricao") ||
    combined.includes("retencao") ||
    combined.includes("controle especial") ||
    combined.includes("c1")
  ) {
    return {
      requiresSpecialNotice: true,
      severity: "moderate",
      label: "Tarja Vermelha sob restrição / Retenção de receita",
      guidance:
        "Consta restrição de prescrição/retenção nos dados oficiais da ANVISA (ex.: antimicrobianos ou controle especial C1). Verifique exigência de duas vias, validade e retenção conforme norma vigente.",
    };
  }

  if (combined.includes("tarja vermelha") || combined.includes("venda sob prescricao")) {
    return {
      requiresSpecialNotice: false,
      severity: "info",
      label: "Venda sob prescrição médica (Tarja Vermelha)",
      guidance:
        "Medicamento sujeito a prescrição médica conforme classificação ANVISA/CMED.",
    };
  }

  if (combined.includes("venda livre") || combined.includes("isento")) {
    return {
      requiresSpecialNotice: false,
      severity: "info",
      label: "Isento de prescrição (MIP / Venda Livre)",
      guidance:
        "Classificado como isento de prescrição na base CMED/ANVISA. A indicação clínica continua sujeita a avaliação individualizada.",
    };
  }

  return {
    requiresSpecialNotice: false,
    severity: "info",
    label: stripe?.trim() || "Classificação regulatória não detalhada na fonte",
    guidance:
      "Consulte a bula oficial aprovada pela ANVISA e a legislação vigente antes da prescrição.",
  };
}

export function formatCentsBrl(cents: number | null | undefined): string {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return "—";
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
