"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthenticatedActorRole } from "@/db/actor";

export interface CreateDiseaseFormProps {
  readonly actorRole: AuthenticatedActorRole;
  readonly initialSpecialtyId?: string;
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly parentCandidates: readonly {
    id: string;
    specialtyId: string;
    name: string;
    slug: string;
    parentId: string | null;
  }[];
}

function slugifyTitle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function parseCommaList(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function CreateDiseaseForm({
  actorRole,
  initialSpecialtyId,
  specialties,
  parentCandidates,
}: CreateDiseaseFormProps) {
  const router = useRouter();
  const [specialtyId, setSpecialtyId] = useState(
    initialSpecialtyId || specialties[0]?.id || "",
  );
  const [parentId, setParentId] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [summary, setSummary] = useState("");
  const [icd10Raw, setIcd10Raw] = useState("");
  const [synonymsRaw, setSynonymsRaw] = useState("");
  const [popularTermsRaw, setPopularTermsRaw] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [visibility, setVisibility] = useState<
    "authenticated_only" | "public_selected"
  >("authenticated_only");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canChoosePublicVisibility =
    actorRole === "clinical_reviewer" || actorRole === "admin";

  const filteredParents = useMemo(
    () => parentCandidates.filter((p) => p.specialtyId === specialtyId),
    [parentCandidates, specialtyId],
  );

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugifyTitle(value));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/admin/diseases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialtyId,
          parentId: parentId || null,
          name,
          slug,
          summary,
          icd10Codes: parseCommaList(icd10Raw),
          synonyms: parseCommaList(synonymsRaw),
          popularTerms: parseCommaList(popularTermsRaw),
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
          visibility: canChoosePublicVisibility
            ? visibility
            : "authenticated_only",
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;

      if (!response.ok || !data?.id) {
        setErrorMessage(
          data?.message ?? "Não foi possível criar o capítulo clínico.",
        );
        setSubmitting(false);
        return;
      }

      router.push(`/admin/biblioteca/doencas/${data.id}`);
      router.refresh();
    } catch {
      setErrorMessage("Erro de comunicação ao salvar o capítulo.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="border-l-2 border-red-600 bg-red-50/70 px-4 py-3 text-xs text-red-900 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
        >
          {errorMessage}
        </div>
      )}

      <fieldset className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
        <legend className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Identificação e organização hierárquica
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Especialidade *
            </span>
            <select
              required
              value={specialtyId}
              onChange={(e) => {
                setSpecialtyId(e.target.value);
                setParentId("");
              }}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs text-[var(--color-text-primary)]"
            >
              {specialties.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Capítulo pai (opcional)
            </span>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs text-[var(--color-text-primary)]"
            >
              <option value="">Capítulo principal (nível raiz)</option>
              {filteredParents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Título clínico *
            </span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={180}
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Ex.: Insuficiência Cardíaca"
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs text-[var(--color-text-primary)]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Slug na URL *
            </span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="ex.: insuficiencia-cardiaca"
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="font-medium text-[var(--color-text-primary)]">
            Resumo editorial *
          </span>
          <textarea
            required
            minLength={10}
            maxLength={1200}
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Síntese objetiva do escopo clínico deste capítulo (1 a 3 frases)."
            className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-3 text-xs leading-relaxed text-[var(--color-text-primary)]"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Códigos CID-10 (separados por vírgula)
            </span>
            <input
              type="text"
              value={icd10Raw}
              onChange={(e) => setIcd10Raw(e.target.value)}
              placeholder="Ex.: I50, I50.0, I50.9"
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Sinônimos e siglas
            </span>
            <input
              type="text"
              value={synonymsRaw}
              onChange={(e) => setSynonymsRaw(e.target.value)}
              placeholder="Ex.: IC, ICC"
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs text-[var(--color-text-primary)]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Termos populares
            </span>
            <input
              type="text"
              value={popularTermsRaw}
              onChange={(e) => setPopularTermsRaw(e.target.value)}
              placeholder="Ex.: coração fraco"
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs text-[var(--color-text-primary)]"
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Ordem de apresentação
            </span>
            <input
              type="number"
              min={0}
              max={9999}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className="tabular-clinical h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs text-[var(--color-text-primary)]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Visibilidade na publicação
            </span>
            <select
              value={visibility}
              disabled={!canChoosePublicVisibility}
              onChange={(e) =>
                setVisibility(
                  e.target.value as "authenticated_only" | "public_selected",
                )
              }
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs text-[var(--color-text-primary)] disabled:opacity-60"
            >
              <option value="authenticated_only">
                Exclusivo para usuários autenticados
              </option>
              {canChoosePublicVisibility && (
                <option value="public_selected">
                  Acesso público selecionado
                </option>
              )}
            </select>
            {!canChoosePublicVisibility && (
              <span className="block text-[11px] text-[var(--color-text-muted)]">
                A definição de acesso público aberto é autorizada durante a
                revisão clínica.
              </span>
            )}
          </label>
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-60"
        >
          {submitting ? "Criando rascunho..." : "Criar rascunho e abrir editor"}
        </button>
        <p className="text-[11px] text-[var(--color-text-muted)]">
          O capítulo nasce como <strong>Rascunho</strong> invisível ao público
          até revisão e publicação formal.
        </p>
      </div>
    </form>
  );
}
