import { z } from "zod";

export const PROFESSIONAL_CATEGORIES = [
  "student",
  "intern",
  "resident",
  "physician",
] as const;

export const THEME_PREFERENCES = ["system", "light", "dark"] as const;

const BRAZILIAN_UF_REGEX = /^[A-Z]{2}$/;
const IBGE_CITY_CODE_REGEX = /^\d{7}$/;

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
 * Campos protegidos (`role`, `anonymizedAt`, `id`, `createdAt`, `updatedAt`)
 * sao explicitamente rejeitados na validacao de entrada (além de trigger + FORCE RLS no PostgreSQL).
 */
export const updateOwnProfileInputSchema = z.strictObject({
  fullName: z.string().trim().min(2).max(160).optional(),
  professionalCategory: z.enum(PROFESSIONAL_CATEGORIES).nullable().optional(),
  specialtyInterest: z.string().trim().max(120).nullable().optional(),
  stateUf: z
    .string()
    .trim()
    .toUpperCase()
    .regex(BRAZILIAN_UF_REGEX, "UF deve conter 2 letras maiúsculas.")
    .nullable()
    .optional(),
  cityName: z.string().trim().max(120).nullable().optional(),
  ibgeCityCode: z
    .string()
    .trim()
    .regex(IBGE_CITY_CODE_REGEX, "Código IBGE deve conter 7 dígitos.")
    .nullable()
    .optional(),
  themePreference: z.enum(THEME_PREFERENCES).optional(),
});

export type SignUpInput = z.infer<typeof signUpInputSchema>;
export type SignInInput = z.infer<typeof signInInputSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordInputSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordInputSchema>;
export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileInputSchema>;
