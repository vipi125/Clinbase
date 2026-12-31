import { sql } from "drizzle-orm";
import {
  char,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { authUsers } from "./auth";
import { specialties } from "./clinical";
import {
  professionalCategoryEnum,
  themePreferenceEnum,
  userRoleEnum,
} from "./enums";

/**
 * Estende auth.auth_users com informacoes pessoais opcionais, localizacao padrao da conta,
 * autodeclaracao de formacao/atuacao profissional (nao verificada) e interesses.
 * A coluna role e protegida por trigger BEFORE UPDATE + FORCE RLS contra auto-alteracao.
 */
export const profiles = pgTable(
  "profiles",
  {
    id: text("id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    displayName: text("display_name"),
    countryCode: char("country_code", { length: 2 }).notNull().default("BR"),
    preferredLanguage: varchar("preferred_language", { length: 16 })
      .notNull()
      .default("pt-BR"),
    role: userRoleEnum("role").notNull().default("reader"),
    professionalCategory: professionalCategoryEnum("professional_category"),
    // Campo legado preservado durante ciclo Expand/Contract; novos interesses usam
    // `primarySpecialtyId` e `profile_specialty_interests`.
    specialtyInterest: text("specialty_interest"),
    educationInstitution: text("education_institution"),
    courseName: text("course_name"),
    educationStage: text("education_stage"),
    residencyInstitution: text("residency_institution"),
    primarySpecialtyId: uuid("primary_specialty_id").references(
      () => specialties.id,
      { onDelete: "set null" },
    ),
    crmUf: char("crm_uf", { length: 2 }),
    crmNumber: varchar("crm_number", { length: 20 }),
    postalCode: varchar("postal_code", { length: 8 }),
    stateUf: char("state_uf", { length: 2 }),
    cityName: text("city_name"),
    neighborhood: text("neighborhood"),
    ibgeCityCode: varchar("ibge_city_code", { length: 7 }),
    interestedModules: text("interested_modules")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    onboardingCompletedAt: timestamp("onboarding_completed_at", {
      withTimezone: true,
    }),
    themePreference: themePreferenceEnum("theme_preference")
      .notNull()
      .default("system"),
    acceptedTermsAt: timestamp("accepted_terms_at", { withTimezone: true }),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("profiles_primary_specialty_id_idx").on(table.primarySpecialtyId),
  ],
);

/**
 * Especialidades de interesse do usuario (integridade referencial com public.specialties).
 * Protegida por FORCE ROW LEVEL SECURITY: acesso estritamente ao proprio titular ou admin.
 */
export const profileSpecialtyInterests = pgTable(
  "profile_specialty_interests",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    specialtyId: uuid("specialty_id")
      .notNull()
      .references(() => specialties.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.profileId, table.specialtyId],
      name: "profile_specialty_interests_pk",
    }),
    index("profile_specialty_interests_specialty_idx").on(table.specialtyId),
  ],
);
