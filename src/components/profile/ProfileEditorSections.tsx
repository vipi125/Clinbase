"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2, MapPin, Search } from "lucide-react";
import {
  MEDICAL_CRM_ELIGIBLE_CATEGORIES,
  type InterestedModule,
  type ProfessionalCategory,
} from "@/auth/schemas";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import {
  BRAZILIAN_UF_OPTIONS,
  COUNTRY_OPTIONS,
  formatPostalCode,
  INTERESTED_MODULE_OPTIONS,
  LANGUAGE_OPTIONS,
  PROFESSIONAL_CATEGORY_OPTIONS,
  type AccountProfileData,
  type ProfileSpecialtyOption,
} from "@/services/profile/constants-client";

export type ProfileSectionKey =
  | "pessoais"
  | "localizacao"
  | "formacao"
  | "interesses";

export interface ProfileEditorSectionsProps {
  readonly mode: "onboarding" | "settings";
  readonly initialProfile: AccountProfileData;
  readonly specialties: readonly ProfileSpecialtyOption[];
  readonly initialSection?: ProfileSectionKey;
}

const ONBOARDING_STEPS: readonly {
  readonly key: "step1" | "step2" | "step3";
  readonly number: string;
  readonly label: string;
}[] = [
  { key: "step1", number: "01", label: "Pessoais e localização" },
  { key: "step2", number: "02", label: "Formação e atuação" },
  { key: "step3", number: "03", label: "Interesses" },
];

const SETTINGS_TABS: readonly {
  readonly key: ProfileSectionKey;
  readonly label: string;
}[] = [
  { key: "pessoais", label: "Informações pessoais" },
  { key: "localizacao", label: "Localização" },
  { key: "formacao", label: "Formação e atuação" },
  { key: "interesses", label: "Interesses e personalização" },
];

export function ProfileEditorSections({
  mode,
  initialProfile,
  specialties,
  initialSection = "pessoais",
}: ProfileEditorSectionsProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<ProfileSectionKey>(initialSection);
  const [onboardingStep, setOnboardingStep] = useState<0 | 1 | 2>(0);

  // Estado dos 4 grupos de campos
  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [displayName, setDisplayName] = useState(
    initialProfile.displayName ?? "",
  );
  const [countryCode, setCountryCode] = useState(
    initialProfile.countryCode || "BR",
  );
  const [preferredLanguage, setPreferredLanguage] = useState(
    initialProfile.preferredLanguage || "pt-BR",
  );

  const [postalCode, setPostalCode] = useState(
    formatPostalCode(initialProfile.postalCode),
  );
  const [stateUf, setStateUf] = useState(initialProfile.stateUf ?? "");
  const [cityName, setCityName] = useState(initialProfile.cityName ?? "");
  const [neighborhood, setNeighborhood] = useState(
    initialProfile.neighborhood ?? "",
  );
  const [ibgeCityCode, setIbgeCityCode] = useState(
    initialProfile.ibgeCityCode ?? "",
  );

  const [professionalCategory, setProfessionalCategory] = useState<
    ProfessionalCategory | ""
  >(initialProfile.professionalCategory ?? "");
  const [educationInstitution, setEducationInstitution] = useState(
    initialProfile.educationInstitution ?? "",
  );
  const [courseName, setCourseName] = useState(
    initialProfile.courseName ?? "",
  );
  const [educationStage, setEducationStage] = useState(
    initialProfile.educationStage ?? "",
  );
  const [residencyInstitution, setResidencyInstitution] = useState(
    initialProfile.residencyInstitution ?? "",
  );
  const [primarySpecialtyId, setPrimarySpecialtyId] = useState(
    initialProfile.primarySpecialtyId ?? "",
  );
  const [crmUf, setCrmUf] = useState(initialProfile.crmUf ?? "");
  const [crmNumber, setCrmNumber] = useState(initialProfile.crmNumber ?? "");

  const [interestSpecialtyIds, setInterestSpecialtyIds] = useState<string[]>([
    ...initialProfile.interestSpecialtyIds,
  ]);
  const [interestedModules, setInterestedModules] = useState<
    InterestedModule[]
  >([...initialProfile.interestedModules]);
  const [specialtyFilter, setSpecialtyFilter] = useState("");

  // Estado de UI
  const [completion, setCompletion] = useState(initialProfile.completion);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    readonly variant: "success" | "error" | "info";
    readonly title: string;
    readonly message: string;
  } | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepNotice, setCepNotice] = useState<string | null>(null);

  const selectedCategoryMeta = PROFESSIONAL_CATEGORY_OPTIONS.find(
    (item) => item.value === professionalCategory,
  );
  const isMedicalCategory = Boolean(
    professionalCategory &&
      MEDICAL_CRM_ELIGIBLE_CATEGORIES.has(professionalCategory),
  );

  const filteredSpecialties = specialtyFilter.trim()
    ? specialties.filter((sp) =>
        sp.name
          .toLowerCase()
          .includes(specialtyFilter.trim().toLowerCase()),
      )
    : specialties;

  async function patchProfile(
    payload: Record<string, unknown>,
    successMessage: string,
  ): Promise<boolean> {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        profile?: AccountProfileData;
        message?: string;
        issues?: { message: string }[];
      };

      if (!response.ok) {
        const detail =
          data.issues?.[0]?.message ??
          data.message ??
          "Não foi possível salvar suas alterações.";
        setFeedback({
          variant: "error",
          title: "Revise os dados informados",
          message: detail,
        });
        return false;
      }

      if (data.profile) {
        setCompletion(data.profile.completion);
      }

      setFeedback({
        variant: "success",
        title: "Alterações salvas",
        message: successMessage,
      });

      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("clinbase:auth-changed"));
      }
      router.refresh();
      return true;
    } catch {
      setFeedback({
        variant: "error",
        title: "Erro de conexão",
        message:
          "Não foi possível conectar ao servidor para salvar seu perfil. Tente novamente em instantes.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleCepLookup() {
    setCepNotice(null);
    const digits = postalCode.replace(/\D/g, "");
    if (digits.length !== 8) {
      setCepNotice(
        "Informe um CEP com 8 dígitos para consultar ou preencha UF e município manualmente.",
      );
      return;
    }

    setCepLoading(true);
    try {
      const res = await fetch(`/api/location/cep/${digits}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = (await res.json()) as {
        postalCode?: string;
        stateUf?: string;
        cityName?: string;
        neighborhood?: string | null;
        ibgeCityCode?: string | null;
        message?: string;
      };

      if (!res.ok || !data.stateUf || !data.cityName) {
        setCepNotice(
          data.message ??
            "Não foi possível localizar este CEP automaticamente. Preencha UF e município manualmente.",
        );
        return;
      }

      setPostalCode(formatPostalCode(data.postalCode ?? digits));
      setStateUf(data.stateUf);
      setCityName(data.cityName);
      if (data.neighborhood) {
        setNeighborhood(data.neighborhood);
      }
      if (data.ibgeCityCode) {
        setIbgeCityCode(data.ibgeCityCode);
      }
      setCepNotice(
        `Localização preenchida para ${data.cityName} — ${data.stateUf}. Você pode ajustar se necessário.`,
      );
    } catch {
      setCepNotice(
        "Consulta automática indisponível no momento. Preencha UF e município manualmente.",
      );
    } finally {
      setCepLoading(false);
    }
  }

  function toggleSpecialtyInterest(id: string) {
    setInterestSpecialtyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleModuleInterest(mod: InterestedModule) {
    setInterestedModules((prev) =>
      prev.includes(mod) ? prev.filter((item) => item !== mod) : [...prev, mod],
    );
  }

  function buildPersonalPayload() {
    return {
      fullName: fullName.trim(),
      displayName: displayName.trim() || null,
      countryCode,
      preferredLanguage,
    };
  }

  function buildLocationPayload() {
    const cleanCep = postalCode.replace(/\D/g, "");
    return {
      postalCode: cleanCep || null,
      stateUf: stateUf || null,
      cityName: cityName.trim() || null,
      neighborhood: neighborhood.trim() || null,
      ibgeCityCode: ibgeCityCode.trim() || null,
    };
  }

  function buildProfessionalPayload() {
    const category = professionalCategory || null;
    const allowCrm = Boolean(
      category && MEDICAL_CRM_ELIGIBLE_CATEGORIES.has(category),
    );
    return {
      professionalCategory: category,
      educationInstitution: educationInstitution.trim() || null,
      courseName: courseName.trim() || null,
      educationStage: educationStage.trim() || null,
      residencyInstitution: residencyInstitution.trim() || null,
      primarySpecialtyId: primarySpecialtyId || null,
      crmUf: allowCrm ? crmUf || null : null,
      crmNumber: allowCrm ? crmNumber.trim() || null : null,
    };
  }

  function buildInterestsPayload() {
    return {
      interestSpecialtyIds,
      interestedModules,
    };
  }

  async function handleSkipOnboarding() {
    await patchProfile(
      { completeOnboarding: true },
      "Você pode completar ou ajustar seu perfil quando desejar em Minha conta.",
    );
    router.push("/conta");
  }

  async function handleOnboardingAdvance() {
    if (onboardingStep === 0) {
      const ok = await patchProfile(
        { ...buildPersonalPayload(), ...buildLocationPayload() },
        "Informações pessoais e localização salvas.",
      );
      if (ok) setOnboardingStep(1);
      return;
    }

    if (onboardingStep === 1) {
      const ok = await patchProfile(
        buildProfessionalPayload(),
        "Informações de formação e atuação salvas.",
      );
      if (ok) setOnboardingStep(2);
      return;
    }

    const ok = await patchProfile(
      { ...buildInterestsPayload(), completeOnboarding: true },
      "Personalização concluída. Redirecionando para sua conta...",
    );
    if (ok) {
      router.push("/conta");
    }
  }

  const inputClassName =
    "h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand-accent)] focus:outline-none disabled:opacity-60";
  const labelClassName =
    "block text-xs font-medium text-[var(--color-text-primary)]";

  function renderPersonalFields() {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Informações pessoais
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Apenas o nome completo é obrigatório. Nome de exibição, país e
            idioma são opcionais.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-full-name" className={labelClassName}>
              Nome completo <span className="text-[var(--color-brand-accent)]">*</span>
            </label>
            <input
              id="profile-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={160}
              required
              className={inputClassName}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-display-name" className={labelClassName}>
              Nome de exibição{" "}
              <span className="font-normal text-[var(--color-text-muted)]">
                (opcional)
              </span>
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              placeholder="Como prefere ser chamado(a)"
              className={inputClassName}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-country" className={labelClassName}>
              País
            </label>
            <select
              id="profile-country"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className={inputClassName}
            >
              {COUNTRY_OPTIONS.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-language" className={labelClassName}>
              Idioma preferencial
            </label>
            <select
              id="profile-language"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className={inputClassName}
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  function renderLocationFields() {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Localização padrão da conta
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Opcional para utilizar a Biblioteca Clínica. Utilizada como região
            de referência nas consultas futuras de preços regionais de
            medicamentos — você poderá selecionar outra cidade temporariamente
            durante uma consulta sem alterar seu perfil. Não solicitamos
            endereço residencial nem número.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-cep" className={labelClassName}>
              CEP{" "}
              <span className="font-normal text-[var(--color-text-muted)]">
                (opcional · útil para preços regionais)
              </span>
            </label>
            <div className="flex gap-2">
              <input
                id="profile-cep"
                type="text"
                inputMode="numeric"
                value={postalCode}
                onChange={(e) =>
                  setPostalCode(formatPostalCode(e.target.value))
                }
                placeholder="00000-000"
                maxLength={9}
                className={`${inputClassName} tabular-clinical font-mono`}
              />
              <button
                type="button"
                onClick={() => void handleCepLookup()}
                disabled={cepLoading}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)] disabled:opacity-60"
              >
                {cepLoading ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Buscar CEP</span>
              </button>
            </div>
            {cepNotice && (
              <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {cepNotice}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-uf" className={labelClassName}>
              Estado (UF){" "}
              <span className="font-normal text-[var(--color-text-muted)]">
                (opcional)
              </span>
            </label>
            <select
              id="profile-uf"
              value={stateUf}
              onChange={(e) => setStateUf(e.target.value)}
              className={inputClassName}
            >
              <option value="">Selecionar UF</option>
              {BRAZILIAN_UF_OPTIONS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-city" className={labelClassName}>
              Município{" "}
              <span className="font-normal text-[var(--color-text-muted)]">
                (opcional · preenchimento manual permitido)
              </span>
            </label>
            <input
              id="profile-city"
              type="text"
              value={cityName}
              onChange={(e) => setCityName(e.target.value)}
              maxLength={120}
              placeholder="Ex.: Porto Alegre"
              className={inputClassName}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-neighborhood" className={labelClassName}>
              Bairro{" "}
              <span className="font-normal text-[var(--color-text-muted)]">
                (opcional)
              </span>
            </label>
            <input
              id="profile-neighborhood"
              type="text"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              maxLength={120}
              placeholder="Opcional"
              className={inputClassName}
            />
          </div>
        </div>
      </div>
    );
  }

  function renderProfessionalFields() {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Formação e atuação profissional
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Todos os campos são opcionais e autodeclarados para personalizar sua
            experiência. O preenchimento não constitui validação de registro
            profissional.
          </p>
        </div>

        <fieldset className="space-y-2.5">
          <legend className={labelClassName}>Categoria profissional</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PROFESSIONAL_CATEGORY_OPTIONS.map((option) => {
              const selected = professionalCategory === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setProfessionalCategory(option.value)}
                  aria-pressed={selected}
                  className={`flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    selected
                      ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)]/50"
                      : "border-[var(--color-border-subtle)] hover:border-[var(--color-border-strong)]"
                  }`}
                >
                  <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {option.label}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {option.shortHint}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          {(!selectedCategoryMeta || selectedCategoryMeta.showEducationFields) && (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-education-institution"
                  className={labelClassName}
                >
                  Instituição de ensino{" "}
                  <span className="font-normal text-[var(--color-text-muted)]">
                    (opcional)
                  </span>
                </label>
                <input
                  id="profile-education-institution"
                  type="text"
                  value={educationInstitution}
                  onChange={(e) => setEducationInstitution(e.target.value)}
                  maxLength={180}
                  placeholder="Ex.: UFRGS, USP, UFSC..."
                  className={inputClassName}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-course" className={labelClassName}>
                  Curso{" "}
                  <span className="font-normal text-[var(--color-text-muted)]">
                    (opcional)
                  </span>
                </label>
                <input
                  id="profile-course"
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  maxLength={120}
                  placeholder="Ex.: Medicina"
                  className={inputClassName}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-education-stage"
                  className={labelClassName}
                >
                  Ano ou semestre de formação{" "}
                  <span className="font-normal text-[var(--color-text-muted)]">
                    (opcional)
                  </span>
                </label>
                <input
                  id="profile-education-stage"
                  type="text"
                  value={educationStage}
                  onChange={(e) => setEducationStage(e.target.value)}
                  maxLength={60}
                  placeholder="Ex.: 5º ano, 9º semestre, Formado em 2022"
                  className={inputClassName}
                />
              </div>
            </>
          )}

          {selectedCategoryMeta?.showResidencyFields && (
            <div className="space-y-1.5">
              <label
                htmlFor="profile-residency-institution"
                className={labelClassName}
              >
                Instituição de residência{" "}
                <span className="font-normal text-[var(--color-text-muted)]">
                  (opcional)
                </span>
              </label>
              <input
                id="profile-residency-institution"
                type="text"
                value={residencyInstitution}
                onChange={(e) => setResidencyInstitution(e.target.value)}
                maxLength={180}
                placeholder="Ex.: Hospital de Clínicas..."
                className={inputClassName}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="profile-primary-specialty"
              className={labelClassName}
            >
              Especialidade principal{" "}
              <span className="font-normal text-[var(--color-text-muted)]">
                (opcional)
              </span>
            </label>
            <select
              id="profile-primary-specialty"
              value={primarySpecialtyId}
              onChange={(e) => setPrimarySpecialtyId(e.target.value)}
              className={inputClassName}
            >
              <option value="">Selecionar especialidade</option>
              {specialties.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </select>
          </div>

          {isMedicalCategory && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="profile-crm-uf" className={labelClassName}>
                  UF do CRM{" "}
                  <span className="font-normal text-[var(--color-text-muted)]">
                    (opcional)
                  </span>
                </label>
                <select
                  id="profile-crm-uf"
                  value={crmUf}
                  onChange={(e) => setCrmUf(e.target.value)}
                  className={inputClassName}
                >
                  <option value="">Selecionar UF</option>
                  {BRAZILIAN_UF_OPTIONS.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-crm-number" className={labelClassName}>
                  Número do CRM{" "}
                  <span className="font-normal text-[var(--color-text-muted)]">
                    (opcional · autodeclarado)
                  </span>
                </label>
                <input
                  id="profile-crm-number"
                  type="text"
                  value={crmNumber}
                  onChange={(e) => setCrmNumber(e.target.value)}
                  maxLength={20}
                  placeholder="Opcional"
                  className={`${inputClassName} tabular-clinical font-mono`}
                />
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  function renderInterestsFields() {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Especialidades e módulos de interesse
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Selecione livremente quantas especialidades e módulos desejar. Todas
            as {specialties.length} especialidades cadastradas estão disponíveis
            sem restrição — suas escolhas orientam a personalização sem bloquear
            nenhuma outra área da plataforma.
          </p>
        </div>

        {/* Especialidades (todas as 18) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={labelClassName}>
              Especialidades de interesse{" "}
              <span className="tabular-clinical font-mono font-normal text-[var(--color-text-muted)]">
                ({interestSpecialtyIds.length} selecionadas)
              </span>
            </p>
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={specialtyFilter}
                onChange={(e) => setSpecialtyFilter(e.target.value)}
                aria-label="Filtrar especialidades"
                placeholder="Filtrar especialidades..."
                className="h-8 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] pr-2.5 pl-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand-accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSpecialties.map((specialty) => {
              const checked = interestSpecialtyIds.includes(specialty.id);
              return (
                <button
                  key={specialty.id}
                  type="button"
                  onClick={() => toggleSpecialtyInterest(specialty.id)}
                  aria-pressed={checked}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    checked
                      ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)]/50 font-medium text-[var(--color-brand-primary)]"
                      : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  <span className="truncate">{specialty.name}</span>
                  {checked && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[var(--color-brand-accent)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Modulos de maior interesse */}
        <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-5">
          <p className={labelClassName}>
            Módulos de maior interesse{" "}
            <span className="tabular-clinical font-mono font-normal text-[var(--color-text-muted)]">
              ({interestedModules.length} selecionados)
            </span>
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            {INTERESTED_MODULE_OPTIONS.map((mod) => {
              const checked = interestedModules.includes(mod.value);
              return (
                <button
                  key={mod.value}
                  type="button"
                  onClick={() => toggleModuleInterest(mod.value)}
                  aria-pressed={checked}
                  className={`flex items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    checked
                      ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)]/50"
                      : "border-[var(--color-border-subtle)] hover:border-[var(--color-border-strong)]"
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {mod.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {mod.description}
                    </p>
                  </div>
                  {checked && (
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-brand-accent)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Indicador discreto de preenchimento (nunca bloqueante) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-4">
        <div className="flex items-center gap-3">
          <span className="tabular-clinical font-mono text-xs font-medium text-[var(--color-brand-primary)]">
            Perfil {completion.percentage}% preenchido
          </span>
          <div
            aria-hidden="true"
            className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]"
          >
            <div
              className="h-full rounded-full bg-[var(--color-brand-accent)] transition-[width]"
              style={{ width: `${completion.percentage}%` }}
            />
          </div>
          <span className="tabular-clinical text-[11px] text-[var(--color-text-muted)]">
            {completion.completedGroups}/{completion.totalGroups} seções
          </span>
        </div>

        {mode === "onboarding" && (
          <button
            type="button"
            onClick={() => void handleSkipOnboarding()}
            disabled={saving}
            className="text-xs font-medium text-[var(--color-text-secondary)] underline-offset-4 hover:text-[var(--color-brand-accent-foreground)] hover:underline"
          >
            Pular por enquanto e ir para minha conta
          </button>
        )}
      </div>

      {feedback && (
        <AuthStatusBanner
          variant={feedback.variant}
          title={feedback.title}
          message={feedback.message}
        />
      )}

      {mode === "onboarding" ? (
        <div className="space-y-7">
          {/* Navegacao leve das 3 etapas */}
          <nav
            aria-label="Etapas de personalização do perfil"
            className="grid gap-2 border-b border-[var(--color-border-subtle)] pb-4 sm:grid-cols-3"
          >
            {ONBOARDING_STEPS.map((step, index) => {
              const isCurrent = onboardingStep === index;
              return (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => setOnboardingStep(index as 0 | 1 | 2)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex items-baseline gap-2 border-t-2 pt-2 text-left transition-colors ${
                    isCurrent
                      ? "border-[var(--color-brand-accent)] text-[var(--color-brand-primary)]"
                      : "border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  <span className="tabular-clinical font-mono text-[11px]">
                    {step.number}
                  </span>
                  <span className="text-xs font-semibold">{step.label}</span>
                </button>
              );
            })}
          </nav>

          {onboardingStep === 0 && (
            <div className="space-y-8">
              {renderPersonalFields()}
              <div className="border-t border-[var(--color-border-subtle)] pt-6">
                {renderLocationFields()}
              </div>
            </div>
          )}

          {onboardingStep === 1 && renderProfessionalFields()}
          {onboardingStep === 2 && renderInterestsFields()}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-5">
            <div className="flex items-center gap-3">
              {onboardingStep > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setOnboardingStep((prev) => (prev - 1) as 0 | 1 | 2)
                  }
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-4 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
                >
                  Voltar etapa
                </button>
              )}
              <Link
                href="/biblioteca"
                className="text-xs text-[var(--color-text-secondary)] underline-offset-4 hover:underline"
              >
                Ir direto para a Biblioteca
              </Link>
            </div>

            <button
              type="button"
              onClick={() => void handleOnboardingAdvance()}
              disabled={saving}
              aria-busy={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-65"
            >
              {saving && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {onboardingStep < 2
                  ? "Salvar e continuar"
                  : "Concluir personalização"}
              </span>
              {!saving && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Abas independentes em /conta/configuracoes */}
          <div
            role="tablist"
            aria-label="Seções de configuração do perfil"
            className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-3"
          >
            {SETTINGS_TABS.map((tab) => {
              const isSelected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setFeedback(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === "pessoais" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void patchProfile(
                  buildPersonalPayload(),
                  "Informações pessoais atualizadas com sucesso.",
                );
              }}
              className="space-y-5"
            >
              {renderPersonalFields()}
              <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-65"
                >
                  {saving && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Salvar informações pessoais
                </button>
              </div>
            </form>
          )}

          {activeTab === "localizacao" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void patchProfile(
                  buildLocationPayload(),
                  "Localização padrão atualizada com sucesso.",
                );
              }}
              className="space-y-5"
            >
              {renderLocationFields()}
              <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-65"
                >
                  {saving && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Salvar localização
                </button>
              </div>
            </form>
          )}

          {activeTab === "formacao" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void patchProfile(
                  buildProfessionalPayload(),
                  "Formação e atuação profissional atualizadas com sucesso.",
                );
              }}
              className="space-y-5"
            >
              {renderProfessionalFields()}
              <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-65"
                >
                  {saving && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Salvar formação e atuação
                </button>
              </div>
            </form>
          )}

          {activeTab === "interesses" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void patchProfile(
                  buildInterestsPayload(),
                  "Interesses e preferências atualizados com sucesso.",
                );
              }}
              className="space-y-5"
            >
              {renderInterestsFields()}
              <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-65"
                >
                  {saving && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Salvar interesses
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
