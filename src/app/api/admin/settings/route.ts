import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

const settingsSchema = z.object({
  usdToNgnRate: z.number().int("Exchange rate must be an integer").min(1).max(1000000),
  profitMarkupKobo: z.number().int("Profit markup must be in Kobo").min(0).max(100000000),
});

export async function GET() {
  const access = await requireAdmin();
  if (access.responseStatus === 401) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (access.responseStatus === 403) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const settings = await prisma.platformSettings.findFirst({ orderBy: { updatedAt: "desc" } });
    const environmentRate = Number(process.env.USD_TO_NGN_RATE);
    const fallbackRate = Number.isSafeInteger(environmentRate) && environmentRate > 0 ? environmentRate : 1600;

    return NextResponse.json({
      usdToNgnRate: settings?.usdToNgnRate ?? fallbackRate,
      profitMarkupKobo: settings?.profitMarkupKobo ?? 100000,
      updatedAt: settings?.updatedAt ?? null,
    });
  } catch (error) {
    console.error("[admin/settings] Failed to load settings", error);
    return NextResponse.json({ error: "Unable to load pricing settings" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const access = await requireAdmin();
  if (access.responseStatus === 401) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (access.responseStatus === 403) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid settings" }, { status: 400 });
  }

  try {
    const current = await prisma.platformSettings.findFirst({ orderBy: { updatedAt: "desc" } });
    const settings = current
      ? await prisma.platformSettings.update({
          where: { id: current.id },
          data: parsed.data,
        })
      : await prisma.platformSettings.create({ data: parsed.data });

    return NextResponse.json({
      usdToNgnRate: settings.usdToNgnRate,
      profitMarkupKobo: settings.profitMarkupKobo,
      updatedAt: settings.updatedAt,
    });
  } catch (error) {
    console.error("[admin/settings] Failed to save settings", error);
    return NextResponse.json({ error: "Unable to save pricing settings" }, { status: 500 });
  }
}
