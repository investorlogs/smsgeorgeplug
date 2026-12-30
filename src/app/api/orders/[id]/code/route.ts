import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/session";
import { checkFiveSimCode } from "@/lib/vendor/fivesim";

function extractCode(check: Awaited<ReturnType<typeof checkFiveSimCode>>): string | null {
  for (const sms of check.sms) {
    if (sms.code?.trim()) return sms.code.trim();

    const text = sms.text?.trim();
    if (text) {
      const match = text.match(/\b(\d{4,8})\b/);
      if (match) return match[1];
    }
  }
  return null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const order = await prisma.numberOrder.findUnique({
    where: { id },
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.userId !== session.sub) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (order.status === "COMPLETED" && order.code) {
    return NextResponse.json({
      status: "COMPLETED",
      code: order.code,
      phoneNumber: order.phoneNumber,
    });
  }

  if (order.status === "CANCELLED" || order.status === "EXPIRED") {
    return NextResponse.json({
      status: order.status,
      code: null,
      phoneNumber: order.phoneNumber,
    });
  }

  try {
    const check = await checkFiveSimCode(order.providerOrderId);
    const code = extractCode(check);

    if (!code) {
      return NextResponse.json({
        status: "PENDING_CODE",
        code: null,
        phoneNumber: order.phoneNumber,
      });
    }

    const completed = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const current = await tx.numberOrder.findUnique({
        where: { id: order.id },
      });

      if (!current) throw new Error("Order disappeared during completion");

      if (current.status === "COMPLETED" && current.code) {
        return current;
      }

      await tx.numberOrder.update({
        where: { id: order.id },
        data: { code, status: "COMPLETED" },
      });

      await tx.adminProfitLedger.create({
        data: {
          orderId: order.id,
          vendorCostNgnKobo: order.vendorCostNgnKobo,
          profitEarnedKobo: order.profitKobo,
        },
      });

      return { ...current, code, status: "COMPLETED" as const };
    });

    return NextResponse.json({
      status: "COMPLETED",
      code: completed.code,
      phoneNumber: order.phoneNumber,
    });
  } catch (error) {
    console.error("Vendor code polling failed", error);
    return NextResponse.json({
      status: "PENDING_CODE",
      code: null,
      phoneNumber: order.phoneNumber,
    });
  }
}
