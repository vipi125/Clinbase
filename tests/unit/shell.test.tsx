import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ClinbaseLogo } from "@/components/brand/ClinbaseLogo";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { ClinicalDisclaimer } from "@/components/layout/ClinicalDisclaimer";
import { AppShell } from "@/components/layout/AppShell";
import { HomePageView } from "@/components/home/HomePageView";
import DocumentosMedicosPage from "@/app/documentos/page";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  MEDICAL_DOCUMENT_AREAS,
  PLATFORM_MODULES,
  SEARCH_CATEGORIES,
} from "@/domain/navigation";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("CLINBASE — Etapa 1.1 (Identidade, Temas, Urologia e Documentos Médicos)", () => {
  it("preserva a estrutura taxonômica (29 especialidades, 4 frentes iniciais, 6 categorias de busca, 8 módulos, 4 áreas documentais)", () => {
    expect(INITIAL_SPECIALTIES).toHaveLength(29);
    const pilots = INITIAL_SPECIALTIES.filter((s) => s.isPilot).map(
      (s) => s.name,
    );
    expect(pilots).toEqual([
      "Cardiologia",
      "Clínica Médica",
      "Emergência",
      "Urologia",
    ]);
    expect(
      INITIAL_SPECIALTIES.some(
        (s) => s.slug === "oncologia" && s.isPilot === false,
      ),
    ).toBe(true);
    expect(
      INITIAL_SPECIALTIES.some(
        (s) => s.slug === "anestesiologia" && s.isPilot === false,
      ),
    ).toBe(true);
    expect(SEARCH_CATEGORIES).toHaveLength(6);
    expect(PLATFORM_MODULES).toHaveLength(8);
    expect(MEDICAL_DOCUMENT_AREAS).toHaveLength(4);
    expect(Object.keys(MATURITY_LABELS)).toEqual([
      "specialty_registered",
      "draft",
      "in_review",
      "published",
    ]);
  });

  it("renderiza o logotipo CLINBASE (Proposta A) sempre em caixa alta", () => {
    render(<ClinbaseLogo variant="full" />);
    const logo = screen.getByLabelText("CLINBASE");
    expect(logo).toBeInTheDocument();
    expect(logo.textContent).toBe("CLINBASE");
  });

  it("oferece alternância entre os três estados de tema (Claro, Escuro e Sistema)", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const lightBtn = screen.getByRole("button", { name: "Tema Claro" });
    const darkBtn = screen.getByRole("button", { name: "Tema Escuro" });
    const systemBtn = screen.getByRole("button", { name: "Tema Sistema" });

    expect(lightBtn).toBeInTheDocument();
    expect(darkBtn).toBeInTheDocument();
    expect(systemBtn).toBeInTheDocument();

    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");

    // Botão compacto para viewports mobile (<640px) alterna entre claro e escuro
    const compactToggle = screen.getByRole("button", {
      name: /Alternar para tema/i,
    });
    expect(compactToggle).toBeInTheDocument();
  });

  it("exibe o aviso legal clínico permanente sem dados de pacientes e sem jargão de desenvolvimento", () => {
    render(<ClinicalDisclaimer />);
    expect(screen.getByText(/Aviso legal clínico:/i)).toBeInTheDocument();
    expect(
      screen.getByText(/não armazena dados de pacientes/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Etapa 1\.1/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Casca Visual/i)).not.toBeInTheDocument();
  });

  it("renderiza AppShell com Documentos médicos imediatamente após Prescrições, 4 especialidades-piloto e busca global", () => {
    render(
      <ThemeProvider>
        <AppShell>
          <HomePageView />
        </AppShell>
      </ThemeProvider>,
    );

    // Assinatura principal oficial
    expect(screen.getByText(/Conhecimento clínico\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/Decisões mais fundamentadas\./i),
    ).toBeInTheDocument();

    // Ordem da navegação principal: Documentos médicos imediatamente após Prescrições
    const desktopAside = screen.getByLabelText("Sumário lateral do CLINBASE");
    const primaryNav = within(desktopAside).getByRole("navigation", {
      name: "Navegação principal",
    });
    const navLinks = within(primaryNav)
      .getAllByRole("link")
      .map((el) => el.textContent?.trim());
    const prescIdx = navLinks.indexOf("Prescrições");
    const docsIdx = navLinks.indexOf("Documentos médicos");
    expect(prescIdx).toBeGreaterThan(-1);
    expect(docsIdx).toBe(prescIdx + 1);

    // 8 módulos na página inicial e ausência de jargão interno de desenvolvimento
    expect(
      screen.getByText("Os 8 módulos integrados do CLINBASE"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/MVP v0\.1/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Etapa 1\./i)).not.toBeInTheDocument();

    // Sumário recolhível
    const collapseBtn = screen.getByRole("button", {
      name: "Recolher sumário lateral",
    });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(collapseBtn);
    expect(
      screen.getByRole("button", { name: "Expandir sumário lateral" }),
    ).toHaveAttribute("aria-expanded", "false");

    // Busca global via clique no gatilho da topbar + fechamento por Escape
    const searchBtn = screen.getByRole("button", {
      name: "Abrir busca global (Ctrl+K)",
    });
    fireEvent.click(searchBtn);
    const searchInput = screen.getByRole("searchbox", {
      name: "Campo de busca global do CLINBASE",
    });
    expect(searchInput).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "uro" } });
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(searchInput).toHaveValue("");
  });

  it("renderiza a página /documentos com as 4 áreas em preparação, sem formulários funcionais e sem jargão interno", () => {
    const { container } = render(<DocumentosMedicosPage />);
    expect(
      screen.getByRole("heading", { name: "Documentos médicos", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Receituários e prescrições")).toBeInTheDocument();
    expect(
      screen.getByText("Atestados e declarações médicas"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Laudos e solicitações de medicamentos"),
    ).toBeInTheDocument();
    expect(screen.getByText("Declaração de Óbito")).toBeInTheDocument();
    expect(screen.getAllByText("Em preparação")).toHaveLength(4);
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByText(/Etapa 1\./i)).not.toBeInTheDocument();
  });
});
