import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ChapterMarkdownContent } from "@/components/library/chapter/ChapterMarkdownContent";

const requireAdminPageActorMock = vi.fn();
const getAdminDashboardMetricsMock = vi.fn();
const listAdminUsersMock = vi.fn();

vi.mock("@/services/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/admin")>();
  return {
    ...actual,
    requireAdminPageActor: (...args: unknown[]) =>
      requireAdminPageActorMock(...args),
    getAdminDashboardMetrics: (...args: unknown[]) =>
      getAdminDashboardMetricsMock(...args),
    listAdminUsers: (...args: unknown[]) => listAdminUsersMock(...args),
  };
});

import AdminDashboardPage from "@/app/admin/page";
import AdminUsersPage from "@/app/admin/usuarios/page";

describe("CLINBASE — Bloco C (UI Editorial, Metricas Reais, Seguranca de Usuarios e Markdown Avancado)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("AdminDashboardPage exibe indicadores reais e oculta contagem/link de usuarios para editor", async () => {
    requireAdminPageActorMock.mockResolvedValueOnce({
      ok: true,
      actor: { kind: "authenticated", actorId: "usr-ed", role: "editor" },
    });
    getAdminDashboardMetricsMock.mockResolvedValueOnce({
      totalDiseases: 4,
      drafts: 2,
      inReview: 1,
      changesRequested: 1,
      approvedAwaitingPublish: 0,
      published: 1,
      archived: 0,
      totalSources: 3,
      totalUsers: null,
    });

    render(await AdminDashboardPage());

    expect(
      screen.getByRole("heading", {
        name: "Painel Editorial e Governança",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Doenças cadastradas")).toBeInTheDocument();
    expect(screen.getByText("1 com correção solicitada")).toBeInTheDocument();
    expect(screen.queryByText("Usuários cadastrados")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Administração de Usuários"),
    ).not.toBeInTheDocument();
  });

  it("AdminUsersPage bloqueia editor e clinical_reviewer com tela 403 sem vazar dados pessoais e renderiza lista segura para admin", async () => {
    requireAdminPageActorMock.mockResolvedValueOnce({
      ok: false,
      reason: "forbidden",
      role: "editor",
    });

    render(await AdminUsersPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", {
        name: "Módulo restrito a administradores",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(listAdminUsersMock).not.toHaveBeenCalled();
    cleanup();

    requireAdminPageActorMock.mockResolvedValueOnce({
      ok: true,
      actor: { kind: "authenticated", actorId: "usr-adm", role: "admin" },
    });
    listAdminUsersMock.mockResolvedValueOnce({
      stats: {
        totalUsers: 2,
        verifiedEmails: 1,
        pendingEmails: 1,
        recentSignups7d: 2,
        byRole: { reader: 1, editor: 0, clinical_reviewer: 0, admin: 1 },
      },
      users: [
        {
          id: "u-1",
          fullName: "Usuário Teste Admin",
          displayName: null,
          email: "admin@clinbase.local",
          emailVerified: true,
          role: "admin",
          professionalCategory: "physician",
          stateUf: "RS",
          cityName: "Porto Alegre",
          specialtyInterests: ["Cardiologia"],
          createdAt: "2026-12-30T10:00:00.000Z",
          lastAccessAt: "2026-12-31T10:00:00.000Z",
          anonymizedAt: null,
        },
      ],
    });

    render(await AdminUsersPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", {
        name: "Administração de Usuários",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Usuário Teste Admin")).toBeInTheDocument();
    expect(screen.getByText("Porto Alegre / RS · Cardiologia")).toBeInTheDocument();
    // Sem botao de exportacao em massa nem exposicao de credenciais na tabela
    expect(
      screen.queryByRole("button", { name: /exportar/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/password_hash/i)).not.toBeInTheDocument();
  });

  it("ChapterMarkdownContent renderiza tabelas clinicas e alertas importantes/seguranca sem HTML inseguro", () => {
    const md = [
      "### Classificação de risco",
      "",
      "| Parâmetro | Referência | Conduta |",
      "| --- | --- | --- |",
      "| Pressão arterial | `>= 140/90` | **Reavaliar** |",
      "",
      "> [!WARNING] Contraindicação absoluta em gestação.",
      "",
      "> [!IMPORTANT] Monitorar função renal em 7 a 14 dias.",
    ].join("\n");

    render(<ChapterMarkdownContent markdown={md} />);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Pressão arterial")).toBeInTheDocument();
    expect(screen.getByText(">= 140/90")).toBeInTheDocument();
    expect(
      screen.getByText("Contraindicação absoluta em gestação."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Monitorar função renal em 7 a 14 dias."),
    ).toBeInTheDocument();
  });
});
