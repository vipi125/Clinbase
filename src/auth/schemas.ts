import { z } from "zod";

export const PROFESSIONAL_CATEGORIES = [
  "student",
  "intern",
  "physician",
  "resident",
  "specialist_physician",
  "other_health_professional",
  "other",
] as const;

export const MEDICAL_CRM_ELIGIBLE_CATEGORIES = new Set<
  (typeof PROFESSIONAL_CATEGORIES)[number]
>(["physician", "resident", "specialist_physician"]);

export const INTERESTED_MODULES = [
  "clinical_library",
  "pharmacology",
  "medical_prescription",
  "protocols_guidelines",
  "sus_access",
  "regional_pricing",
  "medical_documents",
] as const;

export const THEME_PREFERENCES = ["system", "light", "dark"] as const;

export const PREFERRED_LANGUAGES = ["pt-BR", "en", "es"] as const;

export const BRAZILIAN_UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;
const BRAZILIAN_UF_SET = new Set<string>(BRAZILIAN_UFS);
const IBGE_CITY_CODE_REGEX = /^\d{7}$/;
const POSTAL_CODE_DIGITS_REGEX = /^\d{8}$/;
const CRM_NUMBER_REGEX = /^[0-9A-Za-z.-]{3,20}$/;

function optionalTrimmedNullableString(maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength)
    .transform((value) => (value.length === 0 ? null : value))
    .nullable()
    .optional();
}

const optionalUfSchema = z
  .string()
  .trim()
  .toUpperCase()
  .transform((value) => (value.length === 0 ? null : value))
  .refine((value) => value === null || BRAZILIAN_UF_SET.has(value), {
    message: "Informe uma UF brasileira válida (2 letras).",
  })
  .nullable()
  .optional();

const optionalPostalCodeSchema = z
  .string()
  .trim()
  .transform((value) => {
    const digits = value.replace(/\D/g, "");
    return digits.length === 0 ? null : digits;
  })
  .refine(
    (value) => value === null || POSTAL_CODE_DIGITS_REGEX.test(value),
    {
      message: "CEP deve conter 8 dígitos numéricos.",
    },
  )
  .nullable()
  .optional();

/**
 * Schemas com allow-list estrita (`z.strictObject`): rejeitam qualquer campo extra
 * (ex.: `role`, `anonymizedAt`, `emailVerified`, `id`) para mitigar mass assignment.
 */
export const signUpInputSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, "Informe seu nome completo.")
    .max(160, "Nome muito longo."),
  email: z.email("Informe um e-mail válido.").trim().toLowerCase(),
  password: z
    .string()
    .min(8, "A senha deve ter no mínimo 8 caracteres.")
    .max(128, "A senha deve ter no máximo 128 caracteres."),
});

export const signInInputSchema = z.strictObject({
  email: z.email("Informe um e-mail válido.").trim().toLowerCase(),
  password: z.string().min(1, "Informe sua senha.").max(128),
  rememberMe: z.boolean().optional(),
});

export const forgotPasswordInputSchema = z.strictObject({
  email: z.email("Informe um e-mail válido.").trim().toLowerCase(),
});

export const resetPasswordInputSchema = z.strictObject({
  token: z.string().trim().min(16, "Token de redefinição inválido."),
  newPassword: z
    .string()
    .min(8, "A nova senha deve ter no mínimo 8 caracteres.")
    .max(128, "A nova senha deve ter no máximo 128 caracteres."),
});

/**
 * Allow-list estrita para atualizacao do proprio perfil pelo titular.
 * Campos protegidos (`role`, `anonymizedAt`, `id`, `createdAt`, `updatedAt`, `emailVerified`)
 * sao explicitamente rejeitados na validacao de entrada (alem de trigger + FORCE RLS no PostgreSQL).
 */
export const updateOwnProfileInputSchema = z
  .strictObject({
    // A. Informacoes pessoais
    fullName: z
      .string()
      .trim()
      .min(2, "Informe seu nome completo (mínimo 2 caracteres).")
      .max(160, "Nome completo excede o limite permitido.")
      .optional(),
    displayName: optionalTrimmedNullableString(80),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(COUNTRY_CODE_REGEX, "País deve usar código ISO de 2 letras.")
      .optional(),
    preferredLanguage: z.enum(PREFERRED_LANGUAGES).optional(),

    // B. Localizacao padrao da conta (usada como referencia para precos regionais)
    postalCode: optionalPostalCodeSchema,
    stateUf: optionalUfSchema,
    cityName: optionalTrimmedNullableString(120),
    neighborhood: optionalTrimmedNullableString(120),
    ibgeCityCode: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? null : value))
      .refine((value) => value === null || IBGE_CITY_CODE_REGEX.test(value), {
        message: "Código IBGE deve conter 7 dígitos.",
      })
      .nullable()
      .optional(),

    // C. Formacao e atuacao profissional (autodeclarada; nao constitui verificacao profissional)
    professionalCategory: z.enum(PROFESSIONAL_CATEGORIES).nullable().optional(),
    educationInstitution: optionalTrimmedNullableString(180),
    courseName: optionalTrimmedNullableString(120),
    educationStage: optionalTrimmedNullableString(60),
    residencyInstitution: optionalTrimmedNullableString(180),
    primarySpecialtyId: z.uuid("Especialidade principal inválida.").nullable().optional(),
    crmUf: optionalUfSchema,
    crmNumber: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? null : value))
      .refine((value) => value === null || CRM_NUMBER_REGEX.test(value), {
        message: "Informe um número de CRM válido (3 a 20 caracteres).",
      })
      .nullable()
      .optional(),
    // Campo legado preservado durante Expand/Contract
    specialtyInterest: optionalTrimmedNullableString(120),

    // D. Interesses e personalizacao
    interestSpecialtyIds: z
      .array(z.uuid("Identificador de especialidade inválido."))
      .max(50, "Limite de especialidades selecionadas excedido.")
      .transform((ids) => Array.from(new Set(ids)))
      .optional(),
    interestedModules: z
      .array(z.enum(INTERESTED_MODULES))
      .transform((modules) => Array.from(new Set(modules)))
      .optional(),

    // Preferencias e estado de personalizacao inicial
    themePreference: z.enum(THEME_PREFERENCES).optional(),
    completeOnboarding: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.professionalCategory &&
      !MEDICAL_CRM_ELIGIBLE_CATEGORIES.has(data.professionalCategory) &&
      (data.crmNumber || data.crmUf)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["crmNumber"],
        message:
          "CRM é aplicável apenas a médicos (generalista, residente ou especialista).",
      });
    }
  });

export type ProfessionalCategory = (typeof PROFESSIONAL_CATEGORIES)[number];
export type InterestedModule = (typeof INTERESTED_MODULES)[number];
export type SignUpInput = z.infer<typeof signUpInputSchema>;
export type SignInInput = z.infer<typeof signInInputSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordInputSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordInputSchema>;
export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileInputSchema>;
