import "server-only";

import type { NumberOrder, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { checkFiveSimCode, type FiveSimCheck } from "@/lib/vendor/fivesim";

export type OrderState = Pick<NumberOrder, "status" | "code">;

// Vendor statuses that mean no code will arrive and the customer must be repaid.
const FAILED_VENDOR_STATUSES: Record<string, "EXPIRED" | "CANCELLED"> = {
  TIMEOUT: "EXPIRED",
  CANCELED: "CANCELLED",
  BANNED: "CANCELLED",
};

function extractCode(check: FiveSimCheck): string | null {
  for (const sms of check.sms) {
    if (sms.code?.trim()) return sms.code.trim();

    const match = sms.text?.trim().match(/\b(\d{4,8})\b/);
    if (match) return match[1];
  }
  return null;
}

// Checks a pending order with the vendor, then completes it or refunds it.
// Only the request that moves the order out of PENDING_CODE records profit or
// returns money, so simultaneous checks cannot do either twice.
export async function syncPendingOrder(order: NumberOrder): Promise<OrderState> {
  if (order.status !== "PENDING_CODE") return order;

  const check = await checkFiveSimCode(order.providerOrderId);
  const code = extractCode(check);
  const failedStatus = FAILED_VENDOR_STATUSES[check.status.toUpperCase()];
  if (!code && !failedStatus) return order;

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const transition = await tx.numberOrder.updateMany({
      where: { id: order.id, status: "PENDING_CODE" },
      data: code ? { code, status: "COMPLETED" } : { status: failedStatus },
    });

    if (transition.count === 1 && code) {
      await tx.adminProfitLedger.create({
        data: {
          orderId: order.id,
          vendorCostNgnKobo: order.vendorCostNgnKobo,
          profitEarnedKobo: order.profitKobo,
        },
      });
    } else if (transition.count === 1) {
      await tx.user.update({
        where: { id: order.userId },
        data: { walletBalanceKobo: { increment: order.totalChargedKobo } },
      });
      await tx.walletTransaction.create({
        data: {
          userId: order.userId,
          type: "REFUND",
          amountKobo: order.totalChargedKobo,
          reference: `GP-REFUND-ORDER-${order.id}`,
          status: "COMPLETED",
        },
      });
    }

    return tx.numberOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, code: true },
    });
  });
}

// Settles pending orders, newest first so that one stuck order cannot block the
// rest. A vendor failure leaves that order pending to be checked again later.
export async function syncPendingOrders(where: Prisma.NumberOrderWhereInput, limit = 10): Promise<number> {
  const pending = await prisma.numberOrder.findMany({
    where: { ...where, status: "PENDING_CODE" },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  // Small groups, because 5sim rejects bursts of requests.
  for (let start = 0; start < pending.length; start += 10) {
    await Promise.all(
      pending.slice(start, start + 10).map((order) =>
        syncPendingOrder(order).catch((error) => {
          console.error("[orders] Could not check pending order", { orderId: order.id, error });
        }),
      ),
    );
  }
  return pending.length;
}
