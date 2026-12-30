import "server-only";

import { calculateSellingPrice } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { getCatalogServicePriceUsd } from "@/lib/vendor/catalog";

const BASE_URL = "https://5sim.net/v1";

export type FiveSimPurchase = {
  id: number | string;
  phone: string;
  status: string;
};

export type FiveSimCheck = {
  id: number | string;
  phone: string;
  status: string;
  sms: Array<{ code?: string; text?: string }>;
};

export type FiveSimLivePrice = {
  vendorCostUsd: number;
  vendorCostNgnKobo: number;
  profitKobo: number;
  totalChargedKobo: number;
  source: "live" | "sandbox";
};

function getApiKey(): string | null {
  const key = process.env.FIVESIM_API_KEY?.trim();
  if (!key) return null;
  if (/^(replace-with|your-|test-placeholder)/i.test(key)) return null;
  return key;
}

async function getPricingSettings(): Promise<{ usdToNgnRate: number; profitMarkupKobo: number }> {
  try {
    const settings = await prisma.platformSettings.findFirst({ orderBy: { updatedAt: "desc" } });
    const environmentRate = Number(process.env.USD_TO_NGN_RATE);

    return {
      usdToNgnRate:
        settings?.usdToNgnRate && settings.usdToNgnRate > 0
          ? settings.usdToNgnRate
          : Number.isSafeInteger(environmentRate) && environmentRate > 0
            ? environmentRate
            : 1600,
      profitMarkupKobo:
        settings?.profitMarkupKobo && settings.profitMarkupKobo >= 0
          ? settings.profitMarkupKobo
          : 100000,
    };
  } catch (error) {
    console.error("[5sim] Could not read PlatformSettings; using safe defaults", {
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
      message: error instanceof Error ? error.message : String(error),
    });

    const environmentRate = Number(process.env.USD_TO_NGN_RATE);
    return {
      usdToNgnRate: Number.isSafeInteger(environmentRate) && environmentRate > 0 ? environmentRate : 1600,
      profitMarkupKobo: 100000,
    };
  }
}

async function fiveSimFetch(path: string, init?: RequestInit): Promise<Response> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("FIVESIM_API_KEY is not configured");

  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
}

function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function findLowestCost(payload: unknown, country: string, service: string): number | null {
  const costs: number[] = [];

  function visit(value: unknown, depth = 0): void {
    if (depth > 8 || value === null || value === undefined) return;

    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }

    if (typeof value !== "object") return;
    const record = value as Record<string, unknown>;

    const countValue = record.count ?? record.available ?? record.quantity;
    const count = typeof countValue === "number" ? countValue : typeof countValue === "string" ? Number(countValue) : undefined;
    if (count !== undefined && Number.isFinite(count) && count <= 0) return;

    for (const key of ["cost", "price", "cost_usd", "value"] as const) {
      const rawCost = record[key];
      const cost = typeof rawCost === "number" ? rawCost : typeof rawCost === "string" ? Number(rawCost) : NaN;
      if (Number.isFinite(cost) && cost > 0) {
        costs.push(cost);
        return;
      }
    }

    Object.entries(record).forEach(([, child]) => visit(child, depth + 1));
  }

  if (typeof payload === "object" && payload !== null) {
    const root = payload as Record<string, unknown>;
    const countryData = root[country] as unknown;

    if (countryData && typeof countryData === "object") {
      const countryRecord = countryData as Record<string, unknown>;
      visit(countryRecord[service]);
      if (costs.length === 0) visit(countryRecord);
    } else {
      visit(payload);
    }
  } else {
    visit(payload);
  }

  return costs.length > 0 ? Math.min(...costs) : null;
}

function sandboxUsdPrice(country: string, service: string): number {
  const countryPrices: Record<string, number> = {
    russia: 0.12,
    england: 0.18,
    usa: 0.21,
    indonesia: 0.14,
  };
  const serviceMarkup: Record<string, number> = {
    telegram: 1,
    whatsapp: 1.12,
    google: 1.08,
    facebook: 1,
    instagram: 1.15,
  };

  return (countryPrices[country] ?? 0.16) * (serviceMarkup[service] ?? 1);
}

export async function getLivePrice(countryInput: string, serviceInput: string): Promise<FiveSimLivePrice> {
  const country = normalizeSlug(countryInput);
  const service = normalizeSlug(serviceInput);
  if (!country || !service) throw new Error("Country and service are required");

  const settings = await getPricingSettings();

  const catalogPrice = await getCatalogServicePriceUsd(country, service);
  if (catalogPrice) {
    const pricing = calculateSellingPrice(
      catalogPrice.priceUsd,
      settings.usdToNgnRate,
      settings.profitMarkupKobo,
    );
    return {
      vendorCostUsd: catalogPrice.priceUsd,
      ...pricing,
      source: catalogPrice.source,
    };
  }

  const apiKey = getApiKey();

  if (!apiKey) {
    if (process.env.NODE_ENV !== "development") {
      throw new Error("FIVESIM_API_KEY is not configured");
    }

    const vendorUsd = sandboxUsdPrice(country, service);
    const pricing = calculateSellingPrice(vendorUsd, settings.usdToNgnRate, settings.profitMarkupKobo);
    return { vendorCostUsd: vendorUsd, ...pricing, source: "sandbox" };
  }

  const attempts = [
    `/guest/prices`,
    `/guest/prices/${encodeURIComponent(country)}/${encodeURIComponent(service)}`,
  ];

  let lastStatus = 502;

  for (const path of attempts) {
    try {
      const response = await fiveSimFetch(path);
      if (!response.ok) {
        lastStatus = response.status;
        console.error("[5sim] Price endpoint rejected request", {
          path,
          country,
          service,
          status: response.status,
          statusText: response.statusText,
        });
        continue;
      }

      const payload = await response.json() as unknown;
      const vendorUsd = findLowestCost(payload, country, service);

      if (vendorUsd !== null) {
        const pricing = calculateSellingPrice(vendorUsd, settings.usdToNgnRate, settings.profitMarkupKobo);
        return { vendorCostUsd: vendorUsd, ...pricing, source: "live" };
      }

      console.error("[5sim] Price payload contained no in-stock usable price", {
        country,
        service,
        path,
      });
    } catch (error) {
      lastStatus = 502;
      console.error("[5sim] Price request failed", {
        country,
        service,
        path,
        name: error instanceof Error ? error.name : undefined,
        code: (error as { code?: string })?.code,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (process.env.NODE_ENV === "development") {
    const vendorUsd = sandboxUsdPrice(country, service);
    const pricing = calculateSellingPrice(vendorUsd, settings.usdToNgnRate, settings.profitMarkupKobo);
    return { vendorCostUsd: vendorUsd, ...pricing, source: "sandbox" };
  }

  const error = new Error(`5sim live price unavailable (HTTP ${lastStatus})`) as Error & { status?: number };
  error.status = lastStatus === 429 ? 503 : 502;
  throw error;
}

export async function purchaseFiveSimNumber(countryInput: string, serviceInput: string): Promise<FiveSimPurchase> {
  const country = normalizeSlug(countryInput);
  const service = normalizeSlug(serviceInput);
  const apiKey = getApiKey();

  if (!apiKey) {
    const suffix = cryptoRandomDigits(8);
    return {
      id: `sandbox-${Date.now()}-${suffix}`,
      phone: `+${country === "russia" ? "7" : "1"}${suffix}`,
      status: "PENDING",
    };
  }

  const response = await fiveSimFetch(
    `/user/buy/activation/${encodeURIComponent(country)}/any/${encodeURIComponent(service)}`,
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`5sim purchase failed (${response.status}): ${text || "Out of stock"}`);
  }

  const payload = await response.json() as Record<string, unknown>;
  const id = payload.id;
  const phone = payload.phone;
  if ((typeof id !== "number" && typeof id !== "string") || typeof phone !== "string") {
    throw new Error("5sim returned an invalid purchase response");
  }

  return {
    id,
    phone,
    status: typeof payload.status === "string" ? payload.status : "PENDING",
  };
}

export async function checkFiveSimCode(orderId: number | string): Promise<FiveSimCheck> {
  const apiKey = getApiKey();

  if (!apiKey && String(orderId).startsWith("sandbox-")) {
    const elapsed = Date.now() % 10000;
    const delivered = elapsed > 5000;
    return {
      id: orderId,
      phone: `+1555${String(orderId).replace(/\D/g, "").slice(-7).padEnd(7, "0")}`,
      status: delivered ? "READY" : "PENDING",
      sms: delivered ? [{ code: "123456", text: "GeorgePlug sandbox verification code" }] : [],
    };
  }

  const response = await fiveSimFetch(`/user/check/${encodeURIComponent(String(orderId))}`);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`5sim code check failed (${response.status}): ${text}`);
  }

  const payload = await response.json() as Record<string, unknown>;
  const sms = Array.isArray(payload.sms)
    ? payload.sms.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    : [];

  return {
    id: typeof payload.id === "number" || typeof payload.id === "string" ? payload.id : orderId,
    phone: typeof payload.phone === "string" ? payload.phone : "",
    status: typeof payload.status === "string" ? payload.status : "PENDING",
    sms: sms.map((item) => ({
      code: typeof item.code === "string" ? item.code : undefined,
      text: typeof item.text === "string" ? item.text : undefined,
    })),
  };
}

export async function cancelFiveSimOrder(orderId: number | string): Promise<void> {
  if (!getApiKey()) return;

  await fiveSimFetch(`/user/cancel/${encodeURIComponent(String(orderId))}`, {
    method: "GET",
  });
}

function cryptoRandomDigits(length: number): string {
  return Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
}
