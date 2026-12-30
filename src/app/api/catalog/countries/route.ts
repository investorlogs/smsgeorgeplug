import { NextResponse } from "next/server";

import { getCountriesCatalog } from "@/lib/vendor/catalog";

export async function GET() {
  try {
    const countries = await getCountriesCatalog();
    return NextResponse.json(
      { countries },
      {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=3600",
        },
      },
    );
  } catch (error) {
    console.error("[catalog/countries] Failed to load countries", {
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
      message: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      { error: "Country catalog is unavailable right now." },
      { status: 502 },
    );
  }
}
