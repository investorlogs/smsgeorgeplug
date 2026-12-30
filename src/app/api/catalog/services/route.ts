import { NextResponse } from "next/server";

import { getServicesCatalog } from "@/lib/vendor/catalog";

export async function GET(request: Request) {
  const country = new URL(request.url).searchParams.get("country")?.trim();
  if (!country) {
    return NextResponse.json({ error: "Country is required" }, { status: 400 });
  }

  try {
    const services = await getServicesCatalog(country);
    return NextResponse.json(
      { services },
      {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=300",
        },
      },
    );
  } catch (error) {
    console.error("[catalog/services] Failed to load services", {
      country,
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
      message: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      { error: "Service catalog is unavailable for this country." },
      { status: 502 },
    );
  }
}
