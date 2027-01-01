import crypto from "node:crypto";
import { NextResponse } from "next/server";

import { syncPendingOrders } from "@/lib/orders";
import { prisma } from "@/lib/prisma";

export const maxDuration = 60;

// Called daily by Vercel Cron (see vercel.json), which sends CRON_SECRET.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const digest = (value: string) => crypto.createHash("sha256").update(value).digest();
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !crypto.timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const checked = await syncPendingOrders({ createdAt: { lt: new Date(now.getTime() - 20 * 60 * 1000) } }, 50);
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  await prisma.authToken.deleteMany({ where: { expiresAt: { lt: now } } });

  return NextResponse.json({ checked });
}
