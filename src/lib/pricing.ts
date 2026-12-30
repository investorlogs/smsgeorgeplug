import "server-only";

export function calculateSellingPrice(
  vendorUsd: number,
  usdToNgnRate: number,
  markupKobo: number,
): {
  vendorCostNgnKobo: number;
  profitKobo: number;
  totalChargedKobo: number;
} {
  const vendorCostNgnKobo = Math.ceil(vendorUsd * usdToNgnRate) * 100;
  const profitKobo = markupKobo;

  return {
    vendorCostNgnKobo,
    profitKobo,
    totalChargedKobo: vendorCostNgnKobo + profitKobo,
  };
}

export function formatNaira(kobo: number): string {
  const naira = kobo / 100;

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(naira);
}
