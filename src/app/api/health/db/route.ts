import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1 AS ok`;

    const table = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'User'
    `;

    const columns =
      table.length > 0
        ? await prisma.$queryRaw<Array<{ column_name: string }>>`
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'User'
            ORDER BY ordinal_position
          `
        : [];

    return NextResponse.json({
      ok: true,
      database: "connected",
      userTableExists: table.length > 0,
      userColumns: columns.map((column) => column.column_name),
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
        code: extended.code ?? extended.name ?? "UNKNOWN_DB_ERROR",
      },
      { status: 503 }
    );
  }
}
