import { NextResponse } from "next/server";

import { syncPendingOrdersForUser } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/session";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await syncPendingOrdersForUser(session.sub);

    const orders = await prisma.numberOrder.findMany({
      where: { userId: session.sub },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        country: true,
        service: true,
        phoneNumber: true,
        code: true,
        totalChargedKobo: true,
        status: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("[orders] Failed to load orders", error);
    return NextResponse.json({ error: "Unable to load your orders. Please try again shortly." }, { status: 500 });
  }
}
