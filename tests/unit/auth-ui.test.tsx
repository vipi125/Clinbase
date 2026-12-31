import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const pushMock = vi.fn();
const refreshMock = vi.fn();
const redirectMock = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
  redirect: (url: string) => redirectMock(url),
}));

const signInEmailMock = vi.fn();
const signUpEmailMock = vi.fn();
const signOutMock = vi.fn();
const requestPasswordResetMock = vi.fn();
const resetPasswordMock = vi.fn();
const verifyEmailMock = vi.fn();
const sendVerificationEmailMock = vi.fn();

vi.mock("@/auth/client", () => ({
  authClient: {
    signIn: { email: (...args: unknown[]) => signInEmailMock(...args) },
    signUp: { email: (...args: unknown[]) => signUpEmailMock(...args) },
    signOut: (...args: unknown[]) => signOutMock(...args),
    requestPasswordReset: (...args: unknown[]) =>
      requestPasswordResetMock(...args),
    resetPassword: (...args: unknown[]) => resetPasswordMock(...args),
    verifyEmail: (...args: unknown[]) => verifyEmailMock(...args),
    sendVerificationEmail: (...args: unknown[]) =>
      sendVerificationEmailMock(...args),
  },
}));

const getServerActorContextMock = vi.fn();
vi.mock("@/auth/actor-context", () => ({
  getServerActorContext: (...args: unknown[]) =>
    getServerActorContextMock(...args),
}));

import {
  AuthDatabaseUnavailableError,
  AuthEmailTransportNotConfiguredError,
  buildSignInRedirectHref,
  createDefaultAuthEmailTransport,
  mapAuthErrorToMessage,
  requirePrivatePageAccess,
  sanitizeReturnPath,
  type LocalEmailDeliverySink,
} from "@/auth";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { SessionAccountControl } from "@/components/auth/SessionAccountControl";
import { SignInForm } from "@/components/auth/SignInForm";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { VerifyEmailPanel } from "@/components/auth/VerifyEmailPanel";

describe("CLINBASE Etapa 1.2.3B — Interface de Autenticacao, Fluxos Better Auth e Protecao de Rotas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("previne Open Redirect em sanitizeReturnPath e mapeia erros amigaveis em portugues", () => {
    expect(sanitizeReturnPath("/favoritos")).toBe("/favoritos");
    expect(sanitizeReturnPath("/biblioteca/cardiologia?tab=resumo")).toBe(
      "/biblioteca/cardiologia?tab=resumo",
    );
    expect(sanitizeReturnPath("https://evil.example/phish")).toBe("/conta");
    expect(sanitizeReturnPath("//evil.example/phish")).toBe("/conta");
    expect(sanitizeReturnPath("/\\evil.example")).toBe("/conta");
    expect(sanitizeReturnPath("/entrar")).toBe("/conta");
    expect(sanitizeReturnPath("/cadastro?x=1")).toBe("/conta");
    expect(buildSignInRedirectHref("/historico")).toBe(
      "/entrar?next=%2Fhistorico",
    );

    expect(
      mapAuthErrorToMessage({ code: "INVALID_EMAIL_OR_PASSWORD" }),
    ).toMatch(/E-mail ou senha incorretos/i);
    expect(mapAuthErrorToMessage({ status: 503 })).toMatch(
      /temporariamente indisponível/i,
    );
    expect(mapAuthErrorToMessage({ status: 429 })).toMatch(/Muitas tentativas/i);
  });

  it("mantem o transporte de verificacao de e-mail desacoplado e fail-closed em producao", async () => {
    const prodTransport = createDefaultAuthEmailTransport({
      isProduction: true,
    });
    await expect(
      prodTransport.sendVerificationEmail?.({
        to: "dra.ana@clinbase.med.br",
        userName: "Dra. Ana",
        verificationUrl: "https://clinbase.med.br/verificar-email?token=abc",
        token: "abc",
      }),
    ).rejects.toBeInstanceOf(AuthEmailTransportNotConfiguredError);

    const sink: LocalEmailDeliverySink = { delivered: [], verifications: [] };
    const devTransport = createDefaultAuthEmailTransport({
      isProduction: false,
      devSink: sink,
    });
    await devTransport.sendVerificationEmail?.({
      to: "dra.ana@clinbase.med.br",
      userName: "Dra. Ana",
      verificationUrl: "http://localhost:3000/verificar-email?token=dev123",
      token: "dev123",
    });
    expect(sink.verifications).toHaveLength(1);
    expect(sink.verifications?.[0]?.to).toBe("dra.ana@clinbase.med.br");
  });

  it("SignInForm usa atributos semanticos de autofill, valida pos-interacao, alterna visibilidade de senha e autentica via Better Auth", async () => {
    signInEmailMock.mockResolvedValueOnce({ data: { user: { id: "u1" } }, error: null });

    render(
      <AuthPageFrame
        activeFlow="entrar"
        eyebrow="Acesso à Conta"
        title="Entrar no CLINBASE"
        description="Acesse sua conta."
      >
        <SignInForm nextPath="/favoritos" />
      </AuthPageFrame>,
    );

    const emailInput = screen.getByLabelText("E-mail") as HTMLInputElement;
    const passwordInput = screen.getByLabelText("Senha") as HTMLInputElement;
    expect(emailInput).toHaveAttribute("autocomplete", "username");
    expect(emailInput).toHaveAttribute("spellcheck", "false");
    expect(passwordInput).toHaveAttribute("autocomplete", "current-password");
    expect(passwordInput.type).toBe("password");

    // Sem erros prematuros antes de interagir
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/Etapa 1\.2|ActorContext|RLS/i)).not.toBeInTheDocument();

    // Toggle mostrar/ocultar senha
    const toggleBtn = screen.getByRole("button", { name: "Mostrar senha" });
    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe("text");
    expect(
      screen.getByRole("button", { name: "Ocultar senha" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Submissao vazia dispara erros de campo acessiveis
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(signInEmailMock).not.toHaveBeenCalled();

    // Submissao valida chama Better Auth e redireciona para ?next seguro
    fireEvent.change(emailInput, { target: { value: "medico@clinbase.med.br" } });
    fireEvent.change(passwordInput, { target: { value: "SenhaSegura!2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => {
      expect(signInEmailMock).toHaveBeenCalledWith({
        email: "medico@clinbase.med.br",
        password: "SenhaSegura!2026",
        rememberMe: true,
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/favoritos");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("SignInForm exibe alerta claro quando Better Auth retorna credenciais invalidas ou 503", async () => {
    signInEmailMock.mockResolvedValueOnce({
      data: null,
      error: { code: "INVALID_EMAIL_OR_PASSWORD", status: 401 },
    });

    render(<SignInForm />);
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "medico@clinbase.med.br" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
      target: { value: "SenhaErrada!2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/E-mail ou senha incorretos/i);
  });

  it("SignUpForm usa autocomplete=name e new-password sem duplicar senha e conclui cadastro via Better Auth", async () => {
    signUpEmailMock.mockResolvedValueOnce({
      data: { user: { id: "u2", email: "ana@clinbase.med.br" } },
      error: null,
    });

    render(<SignUpForm nextPath="/conta" />);

    const nameInput = screen.getByLabelText("Nome completo");
    const emailInput = screen.getByLabelText("E-mail");
    const passwordInput = screen.getByLabelText("Senha");

    expect(nameInput).toHaveAttribute("autocomplete", "name");
    expect(emailInput).toHaveAttribute("autocomplete", "username");
    expect(passwordInput).toHaveAttribute("autocomplete", "new-password");

    // Senha curta e rejeitada na validacao cliente antes de chamar rede
    fireEvent.change(nameInput, { target: { value: "Dra. Ana Paula" } });
    fireEvent.change(emailInput, { target: { value: "ANA@CLINBASE.MED.BR" } });
    fireEvent.change(passwordInput, { target: { value: "curta" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Criar conta gratuita" }),
    );
    expect(passwordInput).toHaveAttribute("aria-invalid", "true");
    expect(signUpEmailMock).not.toHaveBeenCalled();

    // Senha valida envia payload normalizado
    fireEvent.change(passwordInput, { target: { value: "SenhaClinica!2026" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Criar conta gratuita" }),
    );

    await waitFor(() => {
      expect(signUpEmailMock).toHaveBeenCalledWith({
        name: "Dra. Ana Paula",
        email: "ana@clinbase.med.br",
        password: "SenhaClinica!2026",
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/conta");
  });

  it("ForgotPasswordForm solicita recuperacao e exibe mensagem generica nao-enumeravel", async () => {
    requestPasswordResetMock.mockResolvedValueOnce({
      data: { status: true },
      error: null,
    });

    render(<ForgotPasswordForm />);

    fireEvent.change(screen.getByLabelText("E-mail da conta"), {
      target: { value: "residente@clinbase.med.br" },
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: "Enviar instruções de recuperação",
      }),
    );

    await waitFor(() => {
      expect(requestPasswordResetMock).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "residente@clinbase.med.br",
          redirectTo: expect.stringContaining("/redefinir-senha"),
        }),
      );
    });

    const statusBanner = await screen.findByRole("status");
    expect(statusBanner.textContent).toMatch(/Se houver uma conta associada/i);
  });

  it("ResetPasswordForm bloqueia token ausente e redefine senha quando token valido e informado", async () => {
    const { rerender } = render(<ResetPasswordForm token={null} />);
    expect(screen.getByRole("alert").textContent).toMatch(
      /Link de redefinição inválido ou ausente/i,
    );

    resetPasswordMock.mockResolvedValueOnce({
      data: { status: true },
      error: null,
    });

    rerender(<ResetPasswordForm token="token-valido-1234567890" />);
    const pwdInput = screen.getByLabelText("Nova senha");
    expect(pwdInput).toHaveAttribute("autocomplete", "new-password");

    fireEvent.change(pwdInput, { target: { value: "NovaSenhaForte!2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));

    await waitFor(() => {
      expect(resetPasswordMock).toHaveBeenCalledWith({
        token: "token-valido-1234567890",
        newPassword: "NovaSenhaForte!2026",
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      /Senha redefinida com sucesso/i,
    );
  });

  it("VerifyEmailPanel valida token automaticamente e permite solicitar reenvio desacoplado", async () => {
    verifyEmailMock.mockResolvedValueOnce({
      data: { status: true },
      error: null,
    });

    render(<VerifyEmailPanel token="verif-token-abcdef123456" />);

    await waitFor(() => {
      expect(verifyEmailMock).toHaveBeenCalledWith({
        query: { token: "verif-token-abcdef123456" },
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      /E-mail verificado com sucesso/i,
    );

    cleanup();

    sendVerificationEmailMock.mockResolvedValueOnce({
      data: { status: true },
      error: null,
    });
    render(<VerifyEmailPanel initialEmail="interno@clinbase.med.br" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Enviar link de verificação" }),
    );

    await waitFor(() => {
      expect(sendVerificationEmailMock).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "interno@clinbase.med.br",
          callbackURL: expect.stringContaining("/verificar-email"),
        }),
      );
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Solicitação de verificação enviada/i,
    );
  });

  it("requirePrivatePageAccess protege rotas privadas no servidor (redirect anonimo, acesso autenticado e fail-closed em 503)", async () => {
    // 1. Anonimo -> redireciona para /entrar?next=/favoritos
    getServerActorContextMock.mockResolvedValueOnce(ANONYMOUS_ACTOR);
    await expect(requirePrivatePageAccess("/favoritos")).rejects.toThrow(
      "NEXT_REDIRECT:/entrar?next=%2Ffavoritos",
    );

    // 2. Autenticado -> libera acesso com ActorContext verificado
    const verifiedActor = createServerVerifiedActorContext({
      actorId: "usr_med_01",
      role: "reader",
    });
    getServerActorContextMock.mockResolvedValueOnce(verifiedActor);
    await expect(requirePrivatePageAccess("/favoritos")).resolves.toEqual({
      status: "authenticated",
      actor: verifiedActor,
    });

    // 3. Banco indisponivel -> falha fechado sem crash 500
    getServerActorContextMock.mockRejectedValueOnce(
      new AuthDatabaseUnavailableError(),
    );
    await expect(requirePrivatePageAccess("/conta")).resolves.toEqual({
      status: "unavailable",
    });
  });

  it("SessionAccountControl exibe Entrar para anonimos e conta + sair para sessoes ativas", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        user: {
          id: "usr_1",
          name: "Dra. Beatriz Costa",
          email: "beatriz@clinbase.med.br",
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<SessionAccountControl />);

    // Estado inicial antes do efeito preserva o link Entrar
    expect(
      screen.getByRole("link", { name: "Entrar ou criar conta gratuita" }),
    ).toBeInTheDocument();

    // Apos sincronizacao de sessao, exibe link Minha conta + botao Sair
    const accountLink = await screen.findByRole("link", {
      name: "Minha conta (Dra. Beatriz)",
    });
    expect(accountLink).toHaveAttribute("href", "/conta");
    expect(
      screen.getByRole("button", { name: "Encerrar sessão" }),
    ).toBeInTheDocument();
  });
});
