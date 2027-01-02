import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { GlobalSearchDialog } from "@/components/layout/GlobalSearchDialog";
import { ClinicalSidebar } from "@/components/layout/ClinicalSidebar";
import { HomePageView } from "@/components/home/HomePageView";
import {
  AMBIGUOUS_CLINICAL_ACRONYMS,
  resolveAmbiguousAcronym,
} from "@/services/library/ambiguous-acronyms";
import type { DynamicSpecialtyNavItem } from "@/domain/navigation";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: pushMock }),
}));

const SAMPLE_DYNAMIC_SPECIALTIES: readonly DynamicSpecialtyNavItem[] = [
  {
    slug: "cardiologia",
    name: "Cardiologia",
    publishedChapterCount: 1,
    maturity: "published",
  },
  {
    slug: "pneumologia",
    name: "Pneumologia",
    publishedChapterCount: 0,
    maturity: "specialty_registered",
  },
  {
    slug: "nefrologia",
    name: "Nefrologia",
    publishedChapterCount: 0,
    maturity: "specialty_registered",
  },
];

describe("Etapa 12C-B — Busca global, siglas ambíguas, Home/Sidebar dinâmicas e higiene F-13/F-19", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    pushMock.mockReset();
  });

  it("detecta siglas clínicas ambíguas (IRA, IC, FA, DM, BAV, TV) com múltiplas interpretações explícitas", () => {
    expect(AMBIGUOUS_CLINICAL_ACRONYMS.length).toBeGreaterThanOrEqual(6);

    const ira = resolveAmbiguousAcronym("IRA");
    expect(ira).not.toBeNull();
    expect(ira!.interpretations.length).toBeGreaterThanOrEqual(2);
    expect(
      ira!.interpretations.some((i) => /Injúria Renal Aguda/i.test(i.fullName)),
    ).toBe(true);
    expect(
      ira!.interpretations.some((i) =>
        /Insuficiência Respiratória Aguda/i.test(i.fullName),
      ),
    ).toBe(true);

    const ic = resolveAmbiguousAcronym("ic");
    expect(ic).not.toBeNull();
    expect(ic!.interpretations.length).toBeGreaterThanOrEqual(2);

    expect(resolveAmbiguousAcronym("Insuficiência Cardíaca")).toBeNull();
    expect(resolveAmbiguousAcronym("")).toBeNull();
  });

  it("F-19: renderiza medicamentos correspondentes EXATAMENTE UMA VEZ mesmo quando há capítulos publicados simultaneamente", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/library/search")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            chapters: [
              {
                diseaseId: "d-icfer",
                slug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
                name: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
                summary: "Resumo clínico",
                specialtySlug: "cardiologia",
                specialtyName: "Cardiologia",
                icd10Codes: ["I50.0"],
              },
            ],
            ambiguousAcronym: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/pharmacology/search")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "med-carvedilol",
                slug: "carvedilol",
                displayName: "Carvedilol",
                sampleCommercialNames: ["Coreg", "Cardilol"],
                presentationsCount: 12,
                renameComponents: ["CBAF"],
              },
              // Duplicata intencional para validar deduplicação por ID
              {
                id: "med-carvedilol",
                slug: "carvedilol",
                displayName: "Carvedilol",
                sampleCommercialNames: ["Coreg"],
                presentationsCount: 12,
                renameComponents: ["CBAF"],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <GlobalSearchDialog
        open
        onClose={vi.fn()}
        specialties={SAMPLE_DYNAMIC_SPECIALTIES}
      />,
    );

    const input = screen.getByRole("searchbox", {
      name: "Campo de busca global do CLINBASE",
    });
    fireEvent.change(input, { target: { value: "carve" } });

    await waitFor(() => {
      expect(
        screen.getByText(
          "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("Carvedilol")).toBeInTheDocument();
    });

    // Crítico (F-19): o cabeçalho e o item de medicamento devem aparecer exatamente 1 vez
    expect(
      screen.getAllByText(/Farmacologia Brasileira — Princípios ativos/i),
    ).toHaveLength(1);
    expect(screen.getAllByText("Carvedilol")).toHaveLength(1);
  });

  it("exibe desambiguação explícita ao pesquisar sigla ambígua (IRA) e permite refinar o termo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/library/search")) {
          return new Response(
            JSON.stringify({
              status: "ok",
              chapters: [],
              ambiguousAcronym: resolveAmbiguousAcronym("IRA"),
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    render(
      <GlobalSearchDialog
        open
        onClose={vi.fn()}
        specialties={SAMPLE_DYNAMIC_SPECIALTIES}
      />,
    );

    const input = screen.getByRole("searchbox", {
      name: "Campo de busca global do CLINBASE",
    });
    fireEvent.change(input, { target: { value: "IRA" } });

    const disambiguation = screen.getByRole("region", {
      name: /Desambiguação da sigla IRA/i,
    });
    expect(disambiguation).toBeInTheDocument();
    expect(
      within(disambiguation).getByText(/Injúria Renal Aguda/i),
    ).toBeInTheDocument();
    expect(
      within(disambiguation).getByText(/Insuficiência Respiratória Aguda/i),
    ).toBeInTheDocument();

    fireEvent.click(
      within(disambiguation).getByRole("button", {
        name: /Injúria Renal Aguda/i,
      }),
    );
    expect(input).toHaveValue("Injúria renal aguda");
  });

  it("impede que respostas obsoletas fora de ordem sobrescrevam resultados mais recentes", async () => {
    vi.useFakeTimers();

    let resolveFirstPharma!: (res: Response) => void;
    let callCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/library/search")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ status: "ok", chapters: [], ambiguousAcronym: null }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
          );
        }
        if (url.includes("/api/pharmacology/search")) {
          callCount += 1;
          if (callCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirstPharma = resolve;
            });
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({
                items: [
                  {
                    id: "med-enalapril",
                    slug: "maleato-de-enalapril",
                    displayName: "Maleato de Enalapril",
                    sampleCommercialNames: ["Renitec"],
                    presentationsCount: 8,
                    renameComponents: ["CBAF"],
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
          );
        }
        return Promise.resolve(new Response("{}", { status: 404 }));
      }),
    );

    render(
      <GlobalSearchDialog
        open
        onClose={vi.fn()}
        specialties={SAMPLE_DYNAMIC_SPECIALTIES}
      />,
    );

    const input = screen.getByRole("searchbox", {
      name: "Campo de busca global do CLINBASE",
    });

    // Consulta 1 (lenta)
    fireEvent.change(input, { target: { value: "losar" } });
    await act(async () => {
      vi.advanceTimersByTime(170);
    });

    // Consulta 2 (rápida — deve prevalecer)
    fireEvent.change(input, { target: { value: "enala" } });
    await act(async () => {
      vi.advanceTimersByTime(170);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Maleato de Enalapril")).toBeInTheDocument();

    // Agora a consulta 1 (obsoleta) termina tarde: NÃO pode sobrescrever Enalapril
    await act(async () => {
      resolveFirstPharma(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "med-losartana",
                slug: "losartana-potassica",
                displayName: "Losartana Potássica",
                sampleCommercialNames: ["Cozaar"],
                presentationsCount: 10,
                renameComponents: ["CBAF"],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Maleato de Enalapril")).toBeInTheDocument();
    expect(screen.queryByText("Losartana Potássica")).not.toBeInTheDocument();
  });

  it("exibe estado de erro amigável em indisponibilidade (503), estado vazio honesto, abas de escopo e navegação por teclado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ status: "unavailable" }), { status: 503 })),
    );

    const onClose = vi.fn();
    render(
      <GlobalSearchDialog
        open
        onClose={onClose}
        specialties={SAMPLE_DYNAMIC_SPECIALTIES}
      />,
    );

    const input = screen.getByRole("searchbox", {
      name: "Campo de busca global do CLINBASE",
    });
    fireEvent.change(input, { target: { value: "termoinexistente123" } });

    await waitFor(() => {
      expect(
        screen.getByText(/temporariamente indisponível/i),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Nenhum resultado publicado encontrado para/i),
    ).toBeInTheDocument();

    // Categorias futuras não inventam resultados
    fireEvent.click(screen.getByRole("tab", { name: "Documentos" }));
    expect(
      screen.getByText(/Documentos médicos — Em preparação/i),
    ).toBeInTheDocument();

    // Volta para Todos com query limpa e testa navegação por teclado ArrowDown + Enter
    fireEvent.click(screen.getByRole("tab", { name: "Todos" }));
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(pushMock).toHaveBeenCalledWith("/biblioteca/cardiologia");
    expect(onClose).toHaveBeenCalled();
  });

  it("HomePageView e ClinicalSidebar usam especialidades dinâmicas diferenciando publicado vs. em curadoria, sem divisão por piloto e sem especialidades inativas", () => {
    render(
      <div>
        <ClinicalSidebar
          collapsed={false}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
          specialties={SAMPLE_DYNAMIC_SPECIALTIES}
        />
        <HomePageView
          specialties={SAMPLE_DYNAMIC_SPECIALTIES}
          totalPublishedChapters={1}
        />
      </div>,
    );

    // Não deve mais existir divisão artificial "Frentes iniciais"
    expect(screen.queryByText(/Frentes iniciais/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Áreas de validação inicial/i)).not.toBeInTheDocument();

    // Sidebar mostra contagem real: 1 publicada (Cardiologia) e 2 em curadoria
    const aside = screen.getByLabelText("Sumário lateral do CLINBASE");
    expect(
      within(aside).getByText("Com conteúdo publicado (1)"),
    ).toBeInTheDocument();
    expect(within(aside).getByText("Em curadoria (2)")).toBeInTheDocument();
    expect(within(aside).getByText("Cardiologia")).toBeInTheDocument();

    // Home diferencia publicado (Cardiologia) de cadastradas (Pneumologia, Nefrologia)
    expect(
      screen.getByText(/1 capítulo clínico publicado com snapshot revisado/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Especialidades cadastradas em curadoria \(2\)/i),
    ).toBeInTheDocument();

    // Especialidade ausente/inativa não aparece
    expect(screen.queryByText("Especialidade Inativa")).not.toBeInTheDocument();
  });

  it("HomePageView degrada de forma segura quando o banco está indisponível", () => {
    render(<HomePageView databaseUnavailable />);
    expect(
      screen.getByText(/contagem em tempo real de capítulos publicados está temporariamente indisponível/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Conhecimento clínico\./i)).toBeInTheDocument();
  });

  it("garante filtros de quarentena em loadLinkedMedicationsForPublishedChapter, exibição de cmedCompetence e padronização F-13 nos scripts", () => {
    const pharmaServiceSrc = fs.readFileSync(
      path.resolve("src/services/pharmacology/pharmacology-service.ts"),
      "utf8",
    );
    const linkedStart = pharmaServiceSrc.indexOf(
      "export async function loadLinkedMedicationsForPublishedChapter",
    );
    expect(linkedStart).toBeGreaterThan(-1);
    const linkedBody = pharmaServiceSrc.slice(linkedStart, linkedStart + 2500);
    expect(linkedBody).toContain("anvisaRegulatoryProducts.quarantineStatus");
    expect(linkedBody).toContain('"resolved_confirmed"');
    expect(linkedBody).toContain("anvisaRegulatoryProducts.matchConfidence");
    expect(linkedBody).toContain('"official_id_confirmed"');

    const medDetailPageSrc = fs.readFileSync(
      path.resolve("src/app/medicamentos/[slug]/page.tsx"),
      "utf8",
    );
    expect(medDetailPageSrc).toContain("prod.cmedCompetence");
    expect(medDetailPageSrc).toContain("Competência CMED");

    const seedIcferSrc = fs.readFileSync(
      path.resolve("scripts/pharmacology/seed-icfer-monographs.ts"),
      "utf8",
    );
    expect(seedIcferSrc).not.toContain('visibility: "public_selected"');
    expect(seedIcferSrc).toContain('visibility: "authenticated_only"');
    expect(seedIcferSrc).toContain('identityClassification === "official_dcb_confirmed"');
  });
});
