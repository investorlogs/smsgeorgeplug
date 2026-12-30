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
  });

  if (!response.ok) {
    throw new Error(`5sim catalog request failed (${response.status})`);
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

    if (process.env.NODE_ENV === "development" && !unique.has("russia")) {
      unique.set("russia", { slug: "russia", name: "Russia" });
    }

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

    if (process.env.NODE_ENV === "development") return sandboxCountries;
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

    if (process.env.NODE_ENV === "development") return sandboxServices;
    throw error;
  }
}

export async function getCatalogServicePriceUsd(country: string, service: string): Promise<{ priceUsd: number; source: "live" | "sandbox" } | null> {
  const normalizedCountry = normalizeSlug(country);
  const normalizedService = normalizeSlug(service);

  try {
    const services = await getServicesCatalog(normalizedCountry);
    const matched = services.find((item) => item.slug === normalizedService);
    if (!matched) return null;

    const liveCache = serviceCache.get(normalizedCountry);
    const source = liveCache?.expiresAt && liveCache.expiresAt > Date.now() ? "live" : "sandbox";
    return { priceUsd: matched.priceUsd, source };
  } catch {
    return null;
  }
}
