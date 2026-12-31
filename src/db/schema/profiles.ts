import { char, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { authUsers } from "./auth";
import {
  professionalCategoryEnum,
  themePreferenceEnum,
  userRoleEnum,
} from "./enums";

/**
 * Estende auth.auth_users com autodeclaracao profissional (nao verificada),
 * preferencia de tema e localizacao regional.
 * A coluna role e protegida por trigger BEFORE UPDATE + FORCE RLS contra auto-alteracao.
 */
export const profiles = pgTable("profiles", {
  id: text("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  role: userRoleEnum("role").notNull().default("reader"),
  professionalCategory: professionalCategoryEnum("professional_category"),
  specialtyInterest: text("specialty_interest"),
  stateUf: char("state_uf", { length: 2 }),
  cityName: text("city_name"),
  ibgeCityCode: varchar("ibge_city_code", { length: 7 }),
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
});
