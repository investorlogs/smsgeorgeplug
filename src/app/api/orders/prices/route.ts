import { NextResponse } from "next/server";

import { getCurrentSession } from "@/lib/session";
import { getLivePrice } from "@/lib/vendor/fivesim";

function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const country = normalizeSlug(url.searchParams.get("country") ?? "");
  const service = normalizeSlug(url.searchParams.get("service") ?? "");

  if (!country || !service) {
    return NextResponse.json({ error: "Country and service are required" }, { status: 400 });
  }

  try {
    const pricing = await getLivePrice(country, service);
    return NextResponse.json({
      vendorCostUsdHidden: true,
      vendorCostNgnKobo: pricing.vendorCostNgnKobo,
      profitKobo: pricing.profitKobo,
      sellingPriceKobo: pricing.totalChargedKobo,
      source: pricing.source,
    });
  } catch (error) {
    const status = (error as { status?: number })?.status ?? 502;
    const code = (error as { code?: string })?.code;

    console.error("[orders/prices] Live 5sim price lookup failed", {
      country,
      service,
      code,
      name: error instanceof Error ? error.name : undefined,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (status === 503) {
      return NextResponse.json({ error: "Live pricing is temporarily unavailable. Please try again shortly." }, { status: 503 });
    }

    return NextResponse.json({ error: "Live pricing is unavailable right now. Please try again shortly." }, { status: 502 });
  }
}
