import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const access = await requireAdmin();
  if (access.responseStatus === 401) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (access.responseStatus === 403) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const [profitAggregate, costAggregate, depositAggregate, settings, completedOrders] = await Promise.all([
      prisma.adminProfitLedger.aggregate({
        _sum: { profitEarnedKobo: true },
      }),
      prisma.adminProfitLedger.aggregate({
        _sum: { vendorCostNgnKobo: true },
      }),
      prisma.walletTransaction.aggregate({
        where: { type: "DEPOSIT", status: "COMPLETED" },
        _sum: { amountKobo: true },
      }),
      prisma.platformSettings.findFirst({
        orderBy: { updatedAt: "desc" },
      }),
      prisma.numberOrder.findMany({
        where: { status: "COMPLETED" },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          user: { select: { email: true, name: true } },
          adminProfitLedger: true,
        },
      }),
    ]);

    return NextResponse.json({
      totalProfitKobo: profitAggregate._sum.profitEarnedKobo ?? 0,
      totalVendorCostKobo: costAggregate._sum.vendorCostNgnKobo ?? 0,
      totalCustomerDepositsKobo: depositAggregate._sum.amountKobo ?? 0,
      settings: settings
        ? {
            usdToNgnRate: settings.usdToNgnRate,
            profitMarkupKobo: settings.profitMarkupKobo,
            updatedAt: settings.updatedAt,
          }
        : {
            usdToNgnRate: Number(process.env.USD_TO_NGN_RATE) || 1600,
            profitMarkupKobo: 100000,
            updatedAt: null,
          },
      completedOrders: completedOrders.map((order) => ({
        id: order.id,
        buyerEmail: order.user.email,
        buyerName: order.user.name,
        service: order.service,
        vendorCostNgnKobo: order.vendorCostNgnKobo,
        profitEarnedKobo: order.adminProfitLedger?.profitEarnedKobo ?? 100000,
        totalChargedKobo: order.totalChargedKobo,
        status: order.status,
        phoneNumber: order.phoneNumber,
        createdAt: order.createdAt,
      })),
    });
  } catch (error) {
    console.error("[admin/overview] Failed to load overview", error);
    return NextResponse.json({ error: "Unable to load admin overview" }, { status: 500 });
  }
}
