import { NextResponse } from "next/server";

import { getCurrentSession } from "@/lib/session";
import { getCountriesCatalog } from "@/lib/vendor/catalog";

export async function GET() {
  if (!(await getCurrentSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const countries = await getCountriesCatalog();
    return NextResponse.json(
      { countries },
      {
        headers: {
          "Cache-Control": "private, max-age=60",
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
