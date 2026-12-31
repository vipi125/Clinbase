import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const notFoundMock = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
}));

const loadOverviewMock = vi.fn();
const loadSpecialtyMock = vi.fn();

vi.mock("@/services/library", () => ({
  loadLibraryOverviewForCurrentActor: (...args: unknown[]) =>
    loadOverviewMock(...args),
  loadSpecialtyLibraryForCurrentActor: (...args: unknown[]) =>
    loadSpecialtyMock(...args),
}));

import BibliotecaPage from "@/app/biblioteca/page";
import SpecialtyDetailPage from "@/app/biblioteca/[slug]/page";

describe("CLINBASE — Bloco A (Interface Editorial da Biblioteca Conectada ao Banco)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renderiza /biblioteca com especialidades reais, contagem de capitulos publicados e estado anonimo sem jargao tecnico", async () => {
    loadOverviewMock.mockResolvedValueOnce({
      status: "ok",
      accessLevel: "anonymous",
      actorRole: "anon",
      totalPublishedChapters: 1,
      specialties: [
        {
          id: "sp-1",
          slug: "cardiologia",
          name: "Cardiologia",
          description: null,
          iconName: null,
          isPilot: true,
          sortOrder: 1,
          publishedChapterCount: 1,
          maturity: "published",
        },
        {
          id: "sp-2",
          slug: "urologia",
          name: "Urologia",
          description: null,
          iconName: null,
          isPilot: true,
          sortOrder: 4,
          publishedChapterCount: 0,
          maturity: "specialty_registered",
        },
        {
          id: "sp-3",
          slug: "pediatria",
          name: "Pediatria",
          description: null,
          iconName: null,
          isPilot: false,
          sortOrder: 7,
          publishedChapterCount: 0,
          maturity: "specialty_registered",
        },
      ],
    });

    render(await BibliotecaPage());

    expect(
      screen.getByRole("heading", { name: "Especialidades cadastradas", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 especialidades ativas")).toBeInTheDocument();
    expect(screen.getAllByText("1 capítulo publicado").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Nenhum capítulo publicado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar gratuitamente" })).toHaveAttribute(
      "href",
      "/entrar?next=%2Fbiblioteca",
    );
    expect(screen.queryByText(/RLS|ActorContext|Hyperdrive|Bloco A/i)).not.toBeInTheDocument();
  });

  it("renderiza estado de indisponibilidade amigavel em /biblioteca quando o banco falha", async () => {
    loadOverviewMock.mockResolvedValueOnce({ status: "unavailable" });

    render(await BibliotecaPage());

    expect(screen.getByRole("alert")).toHaveTextContent(
      /Biblioteca temporariamente indisponível/i,
    );
  });

  it("renderiza /biblioteca/[slug] com arvore hierarquica de capitulos publicados e subcapitulos", async () => {
    loadSpecialtyMock.mockResolvedValueOnce({
      status: "ok",
      accessLevel: "authenticated",
      actorRole: "reader",
      totalPublishedChapters: 2,
      specialty: {
        id: "sp-1",
        slug: "cardiologia",
        name: "Cardiologia",
        description: null,
        iconName: null,
        isPilot: true,
        sortOrder: 1,
        publishedChapterCount: 2,
        maturity: "published",
      },
      chapterTree: [
        {
          id: "d-1",
          specialtyId: "sp-1",
          parentId: null,
          slug: "insuficiencia-cardiaca",
          name: "Insuficiência Cardíaca",
          summary: "Abordagem diagnóstica e terapêutica.",
          icd10Codes: ["I50"],
          visibility: "public_selected",
          currentVersion: 2,
          lastReviewedAt: new Date("2026-12-30T00:00:00Z"),
          sortOrder: 1,
          depth: 1,
          children: [
            {
              id: "d-2",
              specialtyId: "sp-1",
              parentId: "d-1",
              slug: "edema-agudo-pulmao",
              name: "Edema Agudo de Pulmão",
              summary: "Conduta na descompensação aguda.",
              icd10Codes: ["J81"],
              visibility: "authenticated_only",
              currentVersion: 1,
              lastReviewedAt: new Date("2026-12-30T00:00:00Z"),
              sortOrder: 1,
              depth: 2,
              children: [],
            },
          ],
        },
      ],
    });

    render(
      await SpecialtyDetailPage({
        params: Promise.resolve({ slug: "cardiologia" }),
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Cardiologia", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 capítulos publicados")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Insuficiência Cardíaca/i }),
    ).toHaveAttribute("href", "/biblioteca/cardiologia/insuficiencia-cardiaca");
    expect(
      screen.getByRole("link", { name: /Edema Agudo de Pulmão/i }),
    ).toHaveAttribute("href", "/biblioteca/cardiologia/edema-agudo-pulmao");
    expect(screen.getByText("CID-10: I50")).toBeInTheDocument();
    expect(screen.getByText("Conta autenticada")).toBeInTheDocument();
  });

  it("renderiza estado vazio honesto em /biblioteca/[slug] sem capitulos publicados e aciona notFound() para slug invalido", async () => {
    loadSpecialtyMock.mockResolvedValueOnce({
      status: "ok",
      accessLevel: "anonymous",
      actorRole: "anon",
      totalPublishedChapters: 0,
      specialty: {
        id: "sp-4",
        slug: "urologia",
        name: "Urologia",
        description: null,
        iconName: null,
        isPilot: true,
        sortOrder: 4,
        publishedChapterCount: 0,
        maturity: "specialty_registered",
      },
      chapterTree: [],
    });

    render(
      await SpecialtyDetailPage({
        params: Promise.resolve({ slug: "urologia" }),
      }),
    );

    expect(screen.getByRole("heading", { name: "Urologia", level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText(/Nenhum capítulo de acesso aberto publicado nesta especialidade/i),
    ).toBeInTheDocument();

    loadSpecialtyMock.mockResolvedValueOnce({ status: "not_found" });
    await expect(
      SpecialtyDetailPage({
        params: Promise.resolve({ slug: "especialidade-inexistente" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });
});
