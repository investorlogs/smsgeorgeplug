import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1 AS ok`;
    return NextResponse.json({
      ok: true,
      database: "connected",
    });
  } catch (error) {
    const extended = error as Error & { code?: string; meta?: unknown; name?: string };

    if (process.env.NODE_ENV !== "production") {
      console.error("[health/db] Database check failed", {
        code: extended.code,
        name: extended.name,
        meta: extended.meta,
        message: extended.message,
        stack: extended.stack,
      });
    }

    return NextResponse.json(
      {
        ok: false,
        database: "unavailable",
      },
      { status: 503 }
    );
  }
}
