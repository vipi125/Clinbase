import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthEmailDeliveryError,
  AuthEmailRateLimitError,
  AuthEmailTransportNotConfiguredError,
  clearAuthEmailRateLimits,
  createDefaultAuthEmailTransport,
  resolveEmailTransportStatus,
  updateOwnProfileInputSchema,
} from "@/auth";
import {
  clearDevEmailOutbox,
  listDevEmailMessagesForRecipient,
} from "@/auth/dev-mail-outbox";
import {
  GET as getProfileHandler,
  PATCH as patchProfileHandler,
} from "@/app/api/account/profile/route";
import { GET as getDevOutboxHandler } from "@/app/api/dev/mail-outbox/route";
import {
  computeProfileCompletion,
  lookupBrazilianCep,
} from "@/services/profile";

describe("CLINBASE — Evolucao de Perfil, Localizacao, CEP e Envio de E-mail", () => {
  beforeEach(() => {
    clearDevEmailOutbox();
    clearAuthEmailRateLimits();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    clearDevEmailOutbox();
    clearAuthEmailRateLimits();
  });

  it("valida atualizacao parcial de perfil, normaliza CEP/UF, permite 7 categorias e bloqueia mass assignment e CRM de nao-medicos", () => {
    // 1. Atualizacao parcial somente de localizacao manual (sem CEP obrigatorio)
    const manualLoc = updateOwnProfileInputSchema.safeParse({
      stateUf: "rs",
      cityName: "Porto Alegre",
      neighborhood: "Moinhos de Vento",
    });
    expect(manualLoc.success).toBe(true);
    if (manualLoc.success) {
      expect(manualLoc.data).toEqual({
        stateUf: "RS",
        cityName: "Porto Alegre",
        neighborhood: "Moinhos de Vento",
      });
    }

    // 2. Normalizacao de CEP com mascara e selecao multipla de especialidades e modulos
    const fullUpdate = updateOwnProfileInputSchema.safeParse({
      fullName: "Dra. Fernanda Souza",
      displayName: "Dra. Fernanda",
      countryCode: "br",
      preferredLanguage: "pt-BR",
      postalCode: "90010-001",
      stateUf: "rs",
      cityName: "Porto Alegre",
      professionalCategory: "specialist_physician",
      residencyInstitution: "Hospital de Clínicas de Porto Alegre",
      crmUf: "rs",
      crmNumber: "45678",
      interestSpecialtyIds: [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "11111111-1111-4111-8111-111111111111",
      ],
      interestedModules: [
        "clinical_library",
        "regional_pricing",
        "medical_documents",
      ],
      completeOnboarding: true,
    });
    expect(fullUpdate.success).toBe(true);
    if (fullUpdate.success) {
      expect(fullUpdate.data.postalCode).toBe("90010001");
      expect(fullUpdate.data.countryCode).toBe("BR");
      expect(fullUpdate.data.crmUf).toBe("RS");
      expect(fullUpdate.data.interestSpecialtyIds).toHaveLength(2);
    }

    // 3. Estudante nao pode informar CRM (e nao e exigido CRM de estudante)
    const studentNoCrm = updateOwnProfileInputSchema.safeParse({
      professionalCategory: "student",
      educationInstitution: "UFRGS",
      courseName: "Medicina",
      educationStage: "7º semestre",
    });
    expect(studentNoCrm.success).toBe(true);

    const studentWithCrm = updateOwnProfileInputSchema.safeParse({
      professionalCategory: "student",
      crmNumber: "12345",
      crmUf: "RS",
    });
    expect(studentWithCrm.success).toBe(false);

    // 4. Mass assignment de role / emailVerified / id rejeitado
    expect(
      updateOwnProfileInputSchema.safeParse({
        fullName: "Tentativa",
        role: "admin",
      }).success,
    ).toBe(false);
    expect(
      updateOwnProfileInputSchema.safeParse({
        emailVerified: true,
      }).success,
    ).toBe(false);
    expect(
      updateOwnProfileInputSchema.safeParse({
        interestedModules: ["modulo_inexistente"],
      }).success,
    ).toBe(false);
  });

  it("calcula indicador discreto de preenchimento do perfil por 4 grupos", () => {
    const initial = computeProfileCompletion({
      fullName: "Dr. Teste",
      countryCode: "BR",
      postalCode: null,
      stateUf: null,
      cityName: null,
      professionalCategory: null,
      interestSpecialtyIds: [],
      interestedModules: [],
    });
    expect(initial.percentage).toBe(25);
    expect(initial.completedGroups).toBe(1);

    const complete = computeProfileCompletion({
      fullName: "Dr. Teste",
      countryCode: "BR",
      postalCode: "90010001",
      stateUf: "RS",
      cityName: "Porto Alegre",
      professionalCategory: "resident",
      interestSpecialtyIds: ["11111111-1111-4111-8111-111111111111"],
      interestedModules: ["clinical_library"],
    });
    expect(complete.percentage).toBe(100);
    expect(complete.completedGroups).toBe(4);
  });

  it("lookupBrazilianCep consulta BrasilAPI, usa fallback ViaCEP e nunca inventa dados em erro", async () => {
    // 1. CEP invalido nao chama rede
    const fetchSpy = vi.fn();
    expect(await lookupBrazilianCep("123", { fetchImpl: fetchSpy })).toEqual({
      status: "invalid",
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. BrasilAPI sucesso
    const okBrasilApi = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        state: "RS",
        city: "Porto Alegre",
        neighborhood: "Centro Histórico",
      }),
    });
    const found = await lookupBrazilianCep("90010-001", {
      fetchImpl: okBrasilApi as unknown as typeof fetch,
    });
    expect(found).toEqual({
      status: "found",
      data: {
        postalCode: "90010001",
        stateUf: "RS",
        cityName: "Porto Alegre",
        neighborhood: "Centro Histórico",
        ibgeCityCode: null,
        source: "brasilapi",
      },
    });

    // 3. Fallback ViaCEP quando BrasilAPI falha com erro de rede
    const fallbackFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          uf: "SC",
          localidade: "Florianópolis",
          bairro: "Centro",
          ibge: "4205407",
        }),
      });
    const foundFallback = await lookupBrazilianCep("88010000", {
      fetchImpl: fallbackFetch as unknown as typeof fetch,
    });
    expect(foundFallback).toEqual({
      status: "found",
      data: {
        postalCode: "88010000",
        stateUf: "SC",
        cityName: "Florianópolis",
        neighborhood: "Centro",
        ibgeCityCode: "4205407",
        source: "viacep",
      },
    });

    // 4. CEP nao encontrado
    const notFoundFetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({}),
    });
    expect(
      await lookupBrazilianCep("99999999", {
        fetchImpl: notFoundFetch as unknown as typeof fetch,
      }),
    ).toEqual({ status: "not_found" });

    // 5. Ambos indisponiveis -> retorna unavailable sem inventar cidade/UF
    const bothDownFetch = vi.fn().mockRejectedValue(new Error("offline"));
    expect(
      await lookupBrazilianCep("90010001", {
        fetchImpl: bothDownFetch as unknown as typeof fetch,
      }),
    ).toEqual({ status: "unavailable" });
  });

  it("transporte de e-mail separa dev_capture, Resend real (falha fechada em erro) e cooldown de reenvio", async () => {
    // 1. Modo dev_capture captura e isola por destinatario
    vi.stubEnv("NODE_ENV", "development");
    expect(resolveEmailTransportStatus({ isProduction: false, env: {} })).toEqual({
      providerConfigured: false,
      mode: "dev_capture",
      providerName: null,
    });

    const devTransport = createDefaultAuthEmailTransport({
      isProduction: false,
      env: {},
      cooldownMs: 60_000,
    });
    await devTransport.sendVerificationEmail?.({
      to: "userA@clinbase.local",
      userName: "Dra. A",
      verificationUrl: "http://localhost:3000/verificar-email?token=tokA",
      token: "tokA",
    });

    expect(listDevEmailMessagesForRecipient("userA@clinbase.local")).toHaveLength(1);
    expect(listDevEmailMessagesForRecipient("userB@clinbase.local")).toHaveLength(0);

    // 2. Cooldown impede abuso de reenvio imediato
    await expect(
      devTransport.sendVerificationEmail?.({
        to: "userA@clinbase.local",
        userName: "Dra. A",
        verificationUrl: "http://localhost:3000/verificar-email?token=tokA2",
        token: "tokA2",
      }),
    ).rejects.toBeInstanceOf(AuthEmailRateLimitError);

    // 3. Producao sem credenciais falha fechado
    const prodUnconfigured = createDefaultAuthEmailTransport({
      isProduction: true,
      env: {},
    });
    await expect(
      prodUnconfigured.sendVerificationEmail?.({
        to: "prod@clinbase.med.br",
        userName: "Dr. Prod",
        verificationUrl: "https://clinbase.med.br/verificar-email?token=t",
        token: "t",
      }),
    ).rejects.toBeInstanceOf(AuthEmailTransportNotConfiguredError);

    // 4. Provedor Resend real envia e nunca trata erro HTTP como sucesso
    const resendOkFetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 200 });
    const resendTransport = createDefaultAuthEmailTransport({
      isProduction: true,
      env: {
        RESEND_API_KEY: "re_test_key_123",
        EMAIL_FROM: "CLINBASE <nao-responder@clinbase.med.br>",
      },
      cooldownMs: 0,
      fetchImpl: resendOkFetch as unknown as typeof fetch,
    });
    await resendTransport.sendPasswordResetEmail({
      to: "medico@clinbase.med.br",
      userName: "Dr. Medico",
      resetUrl: "https://clinbase.med.br/redefinir-senha?token=abc",
      token: "abc",
    });
    expect(resendOkFetch).toHaveBeenCalledTimes(1);

    const resendFailFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 422 });
    const failingResend = createDefaultAuthEmailTransport({
      isProduction: true,
      env: {
        RESEND_API_KEY: "re_test_key_123",
        EMAIL_FROM: "CLINBASE <nao-responder@clinbase.med.br>",
      },
      cooldownMs: 0,
      fetchImpl: resendFailFetch as unknown as typeof fetch,
    });
    await expect(
      failingResend.sendPasswordResetEmail({
        to: "medico@clinbase.med.br",
        userName: "Dr. Medico",
        resetUrl: "https://clinbase.med.br/redefinir-senha?token=abc",
        token: "abc",
      }),
    ).rejects.toBeInstanceOf(AuthEmailDeliveryError);
  });

  it("APIs /api/account/profile rejeitam anonimos (401) e /api/dev/mail-outbox retorna 404 em producao", async () => {
    const getRes = await getProfileHandler(
      new Request("http://localhost:3000/api/account/profile"),
    );
    expect(getRes.status).toBe(401);

    const patchRes = await patchProfileHandler(
      new Request("http://localhost:3000/api/account/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fullName: "Anonimo" }),
      }),
    );
    expect(patchRes.status).toBe(401);

    vi.stubEnv("NODE_ENV", "production");
    const prodOutboxRes = await getDevOutboxHandler(
      new Request("https://clinbase.med.br/api/dev/mail-outbox"),
    );
    expect(prodOutboxRes.status).toBe(404);
  });
});
