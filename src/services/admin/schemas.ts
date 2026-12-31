import { z } from "zod";
import {
  DISEASE_SECTION_TYPES,
  SOURCE_TYPES,
  THERAPEUTIC_LINE_CARE_SETTINGS,
  THERAPEUTIC_LINE_CATEGORIES,
} from "@/services/library";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_SCHEMA = z.string().uuid("Identificador UUID inválido.");

const SAFE_OPTIONAL_URL = z
  .string()
  .trim()
  .max(1000)
  .nullable()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Informe uma URL válida iniciando com http:// ou https://." },
  );

const STRING_LIST_SCHEMA = z
  .array(z.string().trim().min(1).max(120))
  .max(40)
  .default([]);

export const createDiseaseSchema = z
  .object({
    specialtyId: UUID_SCHEMA,
    parentId: UUID_SCHEMA.nullable().optional().default(null),
    name: z
      .string()
      .trim()
      .min(2, "O título deve ter pelo menos 2 caracteres.")
      .max(180, "O título deve ter no máximo 180 caracteres."),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, "O slug deve ter pelo menos 2 caracteres.")
      .max(120, "O slug deve ter no máximo 120 caracteres.")
      .regex(
        SLUG_REGEX,
        "Use apenas letras minúsculas sem acento, números e hífens no slug.",
      ),
    summary: z
      .string()
      .trim()
      .min(10, "Informe um resumo editorial objetivo (mínimo 10 caracteres).")
      .max(1200, "O resumo deve ter no máximo 1200 caracteres."),
    icd10Codes: STRING_LIST_SCHEMA,
    synonyms: STRING_LIST_SCHEMA,
    popularTerms: STRING_LIST_SCHEMA,
    sortOrder: z.number().int().min(0).max(9999).default(0),
    visibility: z
      .enum(["authenticated_only", "public_selected"])
      .optional()
      .default("authenticated_only"),
  })
  .strict();

export const updateDiseaseSchema = z
  .object({
    specialtyId: UUID_SCHEMA.optional(),
    parentId: UUID_SCHEMA.nullable().optional(),
    name: z.string().trim().min(2).max(180).optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(120)
      .regex(SLUG_REGEX, "Slug inválido.")
      .optional(),
    summary: z.string().trim().min(10).max(1200).optional(),
    icd10Codes: STRING_LIST_SCHEMA.optional(),
    synonyms: STRING_LIST_SCHEMA.optional(),
    popularTerms: STRING_LIST_SCHEMA.optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    visibility: z.enum(["authenticated_only", "public_selected"]).optional(),
  })
  .strict();

export const upsertDiseaseSectionSchema = z
  .object({
    sectionType: z.enum(DISEASE_SECTION_TYPES),
    title: z
      .string()
      .trim()
      .min(2, "Título da seção obrigatório.")
      .max(180, "Título muito longo."),
    contentMd: z
      .string()
      .trim()
      .min(5, "O conteúdo clínico da seção é obrigatório.")
      .max(40000, "Conteúdo excede o limite permitido."),
    copyableText: z
      .string()
      .trim()
      .max(20000)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict();

export const reorderSectionsSchema = z
  .object({
    orderedSectionIds: z.array(UUID_SCHEMA).min(1).max(100),
  })
  .strict();

export const upsertTherapeuticLineSchema = z
  .object({
    lineCategory: z.enum(THERAPEUTIC_LINE_CATEGORIES),
    careSetting: z.enum(THERAPEUTIC_LINE_CARE_SETTINGS).default("any"),
    title: z
      .string()
      .trim()
      .min(2, "Título da linha terapêutica obrigatório.")
      .max(180),
    clinicalRationale: z
      .string()
      .trim()
      .min(5, "Informe a recomendação/racional clínico.")
      .max(20000),
    contraindicationsNotes: z
      .string()
      .trim()
      .max(5000)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    sortOrder: z.number().int().min(0).max(9999).default(0),
    medications: z
      .array(
        z
          .object({
            medicationId: UUID_SCHEMA,
            roleNote: z
              .string()
              .trim()
              .max(400)
              .nullable()
              .optional()
              .transform((v) => (v && v.length > 0 ? v : null)),
          })
          .strict(),
      )
      .max(30)
      .optional()
      .default([]),
  })
  .strict();

export const upsertSourceSchema = z
  .object({
    institution: z
      .string()
      .trim()
      .min(2, "Instituição responsável obrigatória.")
      .max(240),
    title: z
      .string()
      .trim()
      .min(4, "Título oficial da fonte obrigatório.")
      .max(400),
    authors: z
      .string()
      .trim()
      .max(400)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    doi: z
      .string()
      .trim()
      .max(160)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    sourceType: z.enum(SOURCE_TYPES),
    publicationYear: z
      .number()
      .int()
      .min(1900, "Ano inválido.")
      .max(new Date().getUTCFullYear() + 1, "Ano fora do intervalo permitido."),
    versionLabel: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    url: SAFE_OPTIONAL_URL,
    licenseOrCopyrightNote: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    accessedAt: z
      .string()
      .trim()
      .min(8, "Informe a data de consulta da fonte.")
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Data de consulta inválida.",
      }),
  })
  .strict();

export const attachDiseaseSourceSchema = z
  .object({
    sourceId: UUID_SCHEMA,
    citationDetail: z
      .string()
      .trim()
      .max(400)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .strict();

export const workflowSubmitReviewSchema = z
  .object({
    submissionNote: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
  })
  .strict();

export const workflowRequestChangesSchema = z
  .object({
    justification: z
      .string()
      .trim()
      .min(10, "Informe uma justificativa objetiva para a devolução (mínimo 10 caracteres).")
      .max(2000),
  })
  .strict();

export const workflowApproveSchema = z
  .object({
    justification: z
      .string()
      .trim()
      .min(5, "Registre uma nota ou justificativa de aprovação.")
      .max(2000),
  })
  .strict();

export const workflowPublishSchema = z
  .object({
    changeSummary: z
      .string()
      .trim()
      .min(8, "Informe o resumo editorial desta versão publicada (mínimo 8 caracteres).")
      .max(1000),
    visibility: z.enum(["authenticated_only", "public_selected"]).optional(),
  })
  .strict();

export const workflowRestoreVersionSchema = z
  .object({
    versionId: UUID_SCHEMA,
    justification: z
      .string()
      .trim()
      .min(8, "Registre a justificativa da restauração (mínimo 8 caracteres).")
      .max(1000),
  })
  .strict();

export const workflowArchiveSchema = z
  .object({
    justification: z
      .string()
      .trim()
      .min(8, "Informe o motivo do arquivamento (mínimo 8 caracteres).")
      .max(1000),
  })
  .strict();

export const updateUserRoleSchema = z
  .object({
    role: z.enum(["reader", "editor", "clinical_reviewer", "admin"]),
    justification: z
      .string()
      .trim()
      .min(5, "Informe a justificativa da alteração de papel.")
      .max(500),
  })
  .strict();

export type CreateDiseaseInput = z.infer<typeof createDiseaseSchema>;
export type UpdateDiseaseInput = z.infer<typeof updateDiseaseSchema>;
export type UpsertDiseaseSectionInput = z.infer<typeof upsertDiseaseSectionSchema>;
export type UpsertTherapeuticLineInput = z.infer<typeof upsertTherapeuticLineSchema>;
export type UpsertSourceInput = z.infer<typeof upsertSourceSchema>;
export type AttachDiseaseSourceInput = z.infer<typeof attachDiseaseSourceSchema>;
