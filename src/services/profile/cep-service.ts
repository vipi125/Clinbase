export interface CepLookupData {
  readonly postalCode: string;
  readonly stateUf: string;
  readonly cityName: string;
  readonly neighborhood: string | null;
  readonly ibgeCityCode: string | null;
  readonly source: "brasilapi" | "viacep";
}

export type CepLookupResult =
  | { readonly status: "found"; readonly data: CepLookupData }
  | { readonly status: "invalid" }
  | { readonly status: "not_found" }
  | { readonly status: "unavailable" };

const CEP_DIGITS_REGEX = /^\d{8}$/;
const UF_REGEX = /^[A-Z]{2}$/;
const IBGE_REGEX = /^\d{7}$/;

function sanitizeText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Consulta CEP em fontes publicas brasileiras (BrasilAPI com fallback ViaCEP)
 * para auxiliar o preenchimento de municipio, UF e bairro.
 * Regra absoluta: nunca inventar dados quando o CEP nao existir ou a consulta falhar.
 */
export async function lookupBrazilianCep(
  rawCep: string,
  options?: {
    readonly fetchImpl?: typeof fetch;
    readonly timeoutMs?: number;
  },
): Promise<CepLookupResult> {
  const digits = rawCep.replace(/\D/g, "");
  if (!CEP_DIGITS_REGEX.test(digits)) {
    return { status: "invalid" };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 4500;

  // 1. BrasilAPI v2
  try {
    const res = await fetchWithTimeout(
      fetchImpl,
      `https://brasilapi.com.br/api/cep/v2/${digits}`,
      timeoutMs,
    );
    if (res.ok) {
      const json = (await res.json()) as {
        state?: unknown;
        city?: unknown;
        neighborhood?: unknown;
      };
      const stateUf = sanitizeText(json.state)?.toUpperCase() ?? null;
      const cityName = sanitizeText(json.city);
      if (stateUf && UF_REGEX.test(stateUf) && cityName) {
        return {
          status: "found",
          data: {
            postalCode: digits,
            stateUf,
            cityName,
            neighborhood: sanitizeText(json.neighborhood),
            ibgeCityCode: null,
            source: "brasilapi",
          },
        };
      }
    } else if (res.status === 404) {
      // Confirma via ViaCEP antes de declarar inexistente apenas se desejar; 404 na BrasilAPI v2
      // ja consulta multiplas bases (Correios/ViaCEP/WideNet).
      return { status: "not_found" };
    }
  } catch {
    // Tenta fallback ViaCEP abaixo
  }

  // 2. Fallback ViaCEP (retorna tambem codigo IBGE do municipio)
  try {
    const res = await fetchWithTimeout(
      fetchImpl,
      `https://viacep.com.br/ws/${digits}/json/`,
      timeoutMs,
    );
    if (res.ok) {
      const json = (await res.json()) as {
        erro?: unknown;
        uf?: unknown;
        localidade?: unknown;
        bairro?: unknown;
        ibge?: unknown;
      };
      if (json.erro === true || json.erro === "true") {
        return { status: "not_found" };
      }
      const stateUf = sanitizeText(json.uf)?.toUpperCase() ?? null;
      const cityName = sanitizeText(json.localidade);
      const rawIbge = sanitizeText(json.ibge);
      const ibgeCityCode =
        rawIbge && IBGE_REGEX.test(rawIbge) ? rawIbge : null;

      if (stateUf && UF_REGEX.test(stateUf) && cityName) {
        return {
          status: "found",
          data: {
            postalCode: digits,
            stateUf,
            cityName,
            neighborhood: sanitizeText(json.bairro),
            ibgeCityCode,
            source: "viacep",
          },
        };
      }
    }
  } catch {
    // Falha de rede nos dois provedores
  }

  return { status: "unavailable" };
}
