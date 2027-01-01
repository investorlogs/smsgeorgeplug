import { NextResponse } from "next/server";

import { syncPendingOrders } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/session";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Refund orders whose code never arrived, even if the customer left the page.
    await syncPendingOrders({ userId: session.sub, createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } });

    const user = await prisma.user.findUnique({
      where: { id: session.sub },
      select: {
        walletBalanceKobo: true,
        emailVerifiedAt: true,
        walletTransactions: {
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            type: true,
            amountKobo: true,
            reference: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        walletBalanceKobo: user.walletBalanceKobo,
        emailVerified: user.emailVerifiedAt !== null,
        transactions: user.walletTransactions,
      },
      { status: 200 },
    );
  } catch (error) {
    const extended = error as Error & { code?: string; meta?: unknown };

    if (process.env.NODE_ENV !== "production") {
      console.error("[wallet] Failed to load wallet", {
        code: extended.code,
        meta: extended.meta,
        message: extended.message,
        stack: extended.stack,
      });
    }

    return NextResponse.json(
      { error: "Unable to load wallet data. Please try again shortly." },
      { status: 500 },
    );
  }
}
