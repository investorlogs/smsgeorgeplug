import "server-only";

const BASE_URL = "https://5sim.net/v1";

export type CatalogCountry = {
  slug: string;
  name: string;
};

export type CatalogService = {
  slug: string;
  name: string;
  qty: number;
  priceUsd: number;
};

const countryCache = new Map<string, { expiresAt: number; value: CatalogCountry[] }>();
const serviceCache = new Map<string, { expiresAt: number; value: CatalogService[] }>();

const popularServices = [
  "whatsapp",
  "telegram",
  "google",
  "facebook",
  "instagram",
  "tiktok",
  "signal",
  "viber",
  "discord",
  "snapchat",
  "pof",
  "twitter",
  "x",
];

const sandboxCountries: CatalogCountry[] = [
  { slug: "russia", name: "Russia" },
  { slug: "england", name: "United Kingdom" },
  { slug: "usa", name: "United States" },
  { slug: "indonesia", name: "Indonesia" },
];

const sandboxServices: CatalogService[] = [
  { slug: "whatsapp", name: "WhatsApp", qty: 1200, priceUsd: 0.14 },
  { slug: "telegram", name: "Telegram", qty: 2400, priceUsd: 0.12 },
  { slug: "google", name: "Google", qty: 900, priceUsd: 0.16 },
  { slug: "facebook", name: "Facebook", qty: 700, priceUsd: 0.13 },
  { slug: "instagram", name: "Instagram", qty: 650, priceUsd: 0.15 },
];

// Sample data is only for local development without a real 5sim key.
export function canUseSampleData(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.FIVESIM_API_KEY?.trim();
}

function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function titleCase(value: string): string {
  const special: Record<string, string> = {
    whatsapp: "WhatsApp",
    telegram: "Telegram",
    google: "Google",
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
    discord: "Discord",
    snapchat: "Snapchat",
    signal: "Signal",
    viber: "Viber",
    pof: "PoF",
    twitter: "Twitter",
    x: "X",
  };

  return special[value] ?? value
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

async function fetchGuestCatalog(path: string): Promise<unknown> {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0 GeorgePlug/1.0",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw Object.assign(new Error(`5sim catalog request failed (${response.status})`), {
      status: response.status === 429 ? 503 : 502,
    });
  }

  return response.json();
}

export async function getCountriesCatalog(): Promise<CatalogCountry[]> {
  const now = Date.now();
  const cached = countryCache.get("countries");
  if (cached && cached.expiresAt > now) return cached.value;

  try {
    const payload = await fetchGuestCatalog("/guest/countries") as unknown;
    const countries: CatalogCountry[] = [];

    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      for (const [rawSlug, rawData] of Object.entries(payload as Record<string, unknown>)) {
        const slug = normalizeSlug(rawSlug);
        if (!slug) continue;

        let name = titleCase(slug);
        if (rawData && typeof rawData === "object") {
          const record = rawData as Record<string, unknown>;
          if (typeof record.text_en === "string" && record.text_en.trim()) {
            name = record.text_en.trim();
          } else if (typeof record.name === "string" && record.name.trim()) {
            name = record.name.trim();
          }
        }

        countries.push({ slug, name });
      }
    } else if (Array.isArray(payload)) {
      for (const item of payload) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        const rawSlug = typeof record.slug === "string"
          ? record.slug
          : typeof record.country === "string"
            ? record.country
            : "";
        const slug = normalizeSlug(rawSlug);
        if (!slug) continue;

        const name = typeof record.name === "string"
          ? record.name.trim()
          : typeof record.text_en === "string"
            ? record.text_en.trim()
            : titleCase(slug);

        countries.push({ slug, name });
      }
    }

    const unique = new Map<string, CatalogCountry>();
    countries.forEach((country) => unique.set(country.slug, country));

    const sorted = [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));

    if (sorted.length === 0) throw new Error("5sim returned an empty countries catalog");

    countryCache.set("countries", { expiresAt: now + 60 * 60 * 1000, value: sorted });
    return sorted;
  } catch (error) {
    console.error("[catalog/countries] 5sim countries unavailable", {
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
      message: error instanceof Error ? error.message : String(error),
    });

    if (canUseSampleData()) return sandboxCountries;
    throw error;
  }
}

export async function getServicesCatalog(countryInput: string): Promise<CatalogService[]> {
  const country = normalizeSlug(countryInput);
  if (!country) throw new Error("Country is required");

  const now = Date.now();
  const cached = serviceCache.get(country);
  if (cached && cached.expiresAt > now) return cached.value;

  try {
    const payload = await fetchGuestCatalog(`/guest/products/${encodeURIComponent(country)}/any`) as unknown;
    const services: CatalogService[] = [];

    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      for (const [rawSlug, rawData] of Object.entries(payload as Record<string, unknown>)) {
        if (!rawData || typeof rawData !== "object") continue;
        const record = rawData as Record<string, unknown>;
        const qty = typeof record.Qty === "number"
          ? record.Qty
          : typeof record.qty === "number"
            ? record.qty
            : typeof record.Qty === "string"
              ? Number(record.Qty)
              : typeof record.qty === "string"
                ? Number(record.qty)
                : 0;
        const priceUsd = typeof record.Price === "number"
          ? record.Price
          : typeof record.price === "number"
            ? record.price
            : typeof record.Price === "string"
              ? Number(record.Price)
              : typeof record.price === "string"
                ? Number(record.price)
                : 0;

        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(priceUsd) || priceUsd <= 0) continue;

        const slug = normalizeSlug(rawSlug);
        if (!slug) continue;
        const name = typeof record.name === "string" && record.name.trim()
          ? record.name.trim()
          : titleCase(slug);

        services.push({ slug, name, qty, priceUsd });
      }
    }

    const unique = new Map<string, CatalogService>();
    services.forEach((service) => unique.set(service.slug, service));

    const sorted = [...unique.values()].sort((a, b) => {
      const aPopular = popularServices.indexOf(a.slug);
      const bPopular = popularServices.indexOf(b.slug);

      if (aPopular !== -1 || bPopular !== -1) {
        if (aPopular === -1) return 1;
        if (bPopular === -1) return -1;
        return aPopular - bPopular;
      }

      return a.name.localeCompare(b.name);
    });

    if (sorted.length === 0) throw new Error("5sim returned no in-stock services");

    serviceCache.set(country, { expiresAt: now + 5 * 60 * 1000, value: sorted });
    return sorted;
  } catch (error) {
    console.error("[catalog/services] 5sim services unavailable", {
      country,
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
      message: error instanceof Error ? error.message : String(error),
    });

    if (canUseSampleData()) return sandboxServices;
    throw error;
  }
}

// Holds the request itself, so simultaneous lookups share one 5sim call.
const priceCache = new Map<string, { expiresAt: number; request: Promise<unknown> }>();

// Returns the highest cost among operators that have this service in stock.
// Numbers are bought from "any" operator, so pricing from a cheaper one could
// sell below cost. Returns null when the service is out of stock.
export async function getHighestInStockCostUsd(countryInput: string, serviceInput: string): Promise<number | null> {
  const country = normalizeSlug(countryInput);
  const service = normalizeSlug(serviceInput);

  let entry = priceCache.get(country);
  if (!entry || entry.expiresAt <= Date.now()) {
    entry = {
      expiresAt: Date.now() + 60 * 1000,
      request: fetchGuestCatalog(`/guest/prices?country=${encodeURIComponent(country)}`),
    };
    priceCache.set(country, entry);
  }

  let payload: unknown;
  try {
    payload = await entry.request;
  } catch (error) {
    if (priceCache.get(country) === entry) priceCache.delete(country);
    throw error;
  }

  const operators = (payload as Record<string, Record<string, Record<string, { cost?: unknown; count?: unknown }>>>)
    ?.[country]?.[service];
  const costs = Object.values(operators ?? {})
    .filter((operator) => Number(operator?.count) > 0)
    .map((operator) => Number(operator.cost))
    .filter((cost) => Number.isFinite(cost) && cost > 0);

  return costs.length > 0 ? Math.max(...costs) : null;
}
