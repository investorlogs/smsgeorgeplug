import { NextResponse } from "next/server";

import { getCurrentSession } from "@/lib/session";
import { getServicesCatalog } from "@/lib/vendor/catalog";

export async function GET(request: Request) {
  if (!(await getCurrentSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
          "Cache-Control": "private, max-age=60",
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
