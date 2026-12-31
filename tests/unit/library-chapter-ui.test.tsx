import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PublishedDiseaseChapterData } from "@/services/library";

const notFoundMock = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
}));

const loadChapterMock = vi.fn();

vi.mock("@/services/library", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/library")>();
  return {
    ...actual,
    loadPublishedDiseaseChapterForCurrentActor: (...args: unknown[]) =>
      loadChapterMock(...args),
  };
});

import DiseaseChapterPage, {
  generateMetadata,
} from "@/app/biblioteca/[slug]/[diseaseSlug]/page";

function createSampleChapter(
  overrides: Partial<PublishedDiseaseChapterData> = {},
): PublishedDiseaseChapterData {
  return {
    diseaseId: "dis-sample",
    slug: "condicao-exemplo",
    specialty: {
      id: "sp-cardio",
      slug: "cardiologia",
      name: "Cardiologia",
    },
    parentChapter: {
      slug: "sindromes-cardiovasculares",
      name: "Síndromes Cardiovasculares",
    },
    visibility: "public_selected",
    isDemoPlaceholder: false,
    versionNumber: 2,
    versionChangeSummary: "Revisão periódica das linhas terapêuticas.",
    publishedAt: "2026-12-30T15:00:00.000Z",
    lastReviewedAt: "2026-12-29T12:00:00.000Z",
    snapshotCapturedAt: "2026-12-30T15:00:00.000Z",
    name: "Condição Exemplo Validada",
    summary: "Síntese editorial validada para consulta clínica rápida.",
    synonyms: ["Sinônimo Clínico A", "Sinônimo Clínico B"],
    icd10Codes: ["I10", "I11.9"],
    sections: [
      {
        id: "sec-1",
        anchorId: "secao-definicao-1",
        sectionType: "definition",
        title: "Definição",
        contentMd:
          "Texto introdutório com **termo destacado** e `valor 140/90`.\n\n- Ponto objetivo 1\n- Ponto objetivo 2",
        copyableText: "Definição limpa copiada com sucesso.",
        sortOrder: 10,
      },
      {
        id: "sec-2",
        anchorId: "secao-diagnostico-2",
        sectionType: "diagnosis",
        title: "Diagnóstico",
        contentMd: "1. Critério primário\n2. Exclusão de causas secundárias",
        copyableText: null,
        sortOrder: 20,
      },
    ],
    therapeuticLines: [
      {
        id: "tl-1",
        category: "first_line",
        careSetting: "outpatient",
        title: "Abordagem inicial recomendada",
        clinicalCondition: "Cenário ambulatorial não complicado",
        recommendationMd: "Associar medidas estruturadas e monitorização.",
        contraindicationsNote: "Evitar se hipersensibilidade documentada.",
        medications: [
          {
            medicationId: "med-1",
            medicationName: "Agente Exemplo",
            doseNote: "50 mg VO 1x/dia",
            notes: "Ajustar conforme resposta clínica.",
          },
        ],
        sortOrder: 1,
      },
    ],
    references: [
      {
        id: "ref-1",
        title: "Diretriz Oficial de Referência 2025",
        institution: "Sociedade Brasileira Exemplo",
        author: "Comitê Editorial",
        publicationYear: 2025,
        sourceType: "clinical_guideline",
        versionLabel: "Ed. 2025",
        citationDetail: "Seção 4, p. 18–24.",
        doi: "10.1000/clinbase-ref",
        url: "https://diretriz.exemplo.org/2025",
        accessedAt: "2026-12-20T00:00:00.000Z",
      },
    ],
    referencesLoadFailed: false,
    versionHistory: [
      {
        versionNumber: 2,
        changeSummary: "Revisão periódica das linhas terapêuticas.",
        publishedAt: "2026-12-30T15:00:00.000Z",
        isRestoration: false,
      },
      {
        versionNumber: 1,
        changeSummary: "Publicação inicial validada.",
        publishedAt: "2026-12-01T12:00:00.000Z",
        isRestoration: false,
      },
    ],
    ...overrides,
  };
}

describe("CLINBASE — Bloco B (Interface Editorial de Leitura do Capitulo Clinico)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renderiza capitulo publicado completo com breadcrumb, metadados, indice, secoes copiaveis, linhas terapeuticas, referencias externas e historico sem jargao tecnico", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    loadChapterMock.mockResolvedValueOnce({
      status: "ok",
      chapter: createSampleChapter(),
    });

    render(
      await DiseaseChapterPage({
        params: Promise.resolve({
          slug: "cardiologia",
          diseaseSlug: "condicao-exemplo",
        }),
      }),
    );

    // Cabecalho, breadcrumb e metadados
    expect(
      screen.getByRole("heading", {
        name: "Condição Exemplo Validada",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Versão publicada v2")).toBeInTheDocument();
    expect(screen.getByText("I10 · I11.9")).toBeInTheDocument();
    expect(
      screen.getByText(/Sinônimo Clínico A, Sinônimo Clínico B/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Síndromes Cardiovasculares" }),
    ).toHaveAttribute(
      "href",
      "/biblioteca/cardiologia/sindromes-cardiovasculares",
    );
    expect(
      screen.getByText(/Não substitui o julgamento clínico individualizado/i),
    ).toBeInTheDocument();

    // Indice lateral (desktop) e recolhivel (mobile)
    expect(screen.getByText(/Índice do capítulo/i)).toBeInTheDocument();
    expect(screen.getByText("Neste capítulo")).toBeInTheDocument();

    // Linhas terapeuticas
    expect(
      screen.getByRole("heading", { name: "Linhas terapêuticas", level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Agente Exemplo")).toBeInTheDocument();
    expect(screen.getByText("50 mg VO 1x/dia")).toBeInTheDocument();
    expect(
      screen.getByText(/Evitar se hipersensibilidade documentada/i),
    ).toBeInTheDocument();

    // Referencia com link externo seguro
    const externalLink = screen.getByRole("link", {
      name: /Abrir fonte original/i,
    });
    expect(externalLink).toHaveAttribute(
      "href",
      "https://diretriz.exemplo.org/2025",
    );
    expect(externalLink).toHaveAttribute("target", "_blank");
    expect(externalLink).toHaveAttribute("rel", "noopener noreferrer");

    // Historico publico sem dados privados ou jargao de implementacao
    expect(
      screen.getByText(/Ver histórico de versões publicadas \(2\)/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/RLS|ActorContext|Hyperdrive|published_snapshot|audit_logs|Bloco B/i),
    ).not.toBeInTheDocument();

    // Botao de copiar bloco funciona e envia texto limpo
    const copyDefButton = screen.getByRole("button", {
      name: "Copiar conteúdo da seção Definição",
    });
    fireEvent.click(copyDefButton);
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        "Definição limpa copiada com sucesso.",
      );
      expect(copyDefButton).toHaveTextContent("Copiado");
    });
  });

  it("exibe banner explicito de placeholder quando isDemoPlaceholder e true e exibe erro controlado quando referencias falham", async () => {
    loadChapterMock.mockResolvedValueOnce({
      status: "ok",
      chapter: createSampleChapter({
        isDemoPlaceholder: true,
        references: [],
        referencesLoadFailed: true,
      }),
    });

    render(
      await DiseaseChapterPage({
        params: Promise.resolve({
          slug: "cardiologia",
          diseaseSlug: "condicao-exemplo",
        }),
      }),
    );

    expect(
      screen.getByText(
        /\[CONTEÚDO DEMONSTRATIVO DE DESENVOLVIMENTO — NÃO UTILIZAR PARA CONDUTA CLÍNICA\]/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Não foi possível carregar os detalhes das referências/i,
    );
  });

  it("renderiza estados de requires_auth (sem vazamento), invalid_snapshot, unavailable e aciona notFound() em not_found", async () => {
    // requires_auth: nao vaza titulo ou conteudo do capitulo
    loadChapterMock.mockResolvedValueOnce({
      status: "requires_auth",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });
    render(
      await DiseaseChapterPage({
        params: Promise.resolve({
          slug: "cardiologia",
          diseaseSlug: "capitulo-privado",
        }),
      }),
    );
    expect(
      screen.getByRole("heading", {
        name: "Conteúdo exclusivo para usuários autenticados",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Entrar na minha conta" }),
    ).toHaveAttribute(
      "href",
      "/entrar?next=%2Fbiblioteca%2Fcardiologia%2Fcapitulo-privado",
    );
    expect(screen.queryByText(/Condição Exemplo/i)).not.toBeInTheDocument();
    cleanup();

    // invalid_snapshot
    loadChapterMock.mockResolvedValueOnce({
      status: "invalid_snapshot",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });
    render(
      await DiseaseChapterPage({
        params: Promise.resolve({
          slug: "cardiologia",
          diseaseSlug: "capitulo-invalido",
        }),
      }),
    );
    expect(
      screen.getByRole("heading", {
        name: "Versão publicada indisponível",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/snapshot/i)).not.toBeInTheDocument();
    cleanup();

    // unavailable
    loadChapterMock.mockResolvedValueOnce({ status: "unavailable" });
    render(
      await DiseaseChapterPage({
        params: Promise.resolve({
          slug: "cardiologia",
          diseaseSlug: "qualquer",
        }),
      }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Biblioteca temporariamente indisponível/i,
    );
    cleanup();

    // not_found -> chama notFound()
    loadChapterMock.mockResolvedValueOnce({ status: "not_found" });
    await expect(
      DiseaseChapterPage({
        params: Promise.resolve({
          slug: "cardiologia",
          diseaseSlug: "capitulo-inexistente",
        }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it("generateMetadata nao vaza titulo nem resumo de capitulos restritos ou inexistentes", async () => {
    loadChapterMock.mockResolvedValueOnce({
      status: "requires_auth",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });
    const restrictedMeta = await generateMetadata({
      params: Promise.resolve({
        slug: "cardiologia",
        diseaseSlug: "secreto",
      }),
    });
    expect(restrictedMeta.title).toBe(
      "Conteúdo restrito · Biblioteca Clínica · CLINBASE",
    );
    expect(restrictedMeta.description).toBeUndefined();

    loadChapterMock.mockResolvedValueOnce({ status: "not_found" });
    const notFoundMeta = await generateMetadata({
      params: Promise.resolve({
        slug: "cardiologia",
        diseaseSlug: "nao-existe",
      }),
    });
    expect(notFoundMeta.title).toBe("Biblioteca Clínica · CLINBASE");

    loadChapterMock.mockResolvedValueOnce({
      status: "ok",
      chapter: createSampleChapter(),
    });
    const okMeta = await generateMetadata({
      params: Promise.resolve({
        slug: "cardiologia",
        diseaseSlug: "condicao-exemplo",
      }),
    });
    expect(okMeta.title).toBe(
      "Condição Exemplo Validada · Cardiologia · CLINBASE",
    );
    expect(okMeta.description).toBe(
      "Síntese editorial validada para consulta clínica rápida.",
    );
  });
});
