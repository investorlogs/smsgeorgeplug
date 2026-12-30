import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export async function creditCompletedDeposit(reference: string, amountKobo: number, expectedUserId?: string) {
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
    return { ok: false as const, reason: "amount_mismatch" as const };
  }

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const transaction = await tx.walletTransaction.findUnique({
      where: { reference },
    });

    if (!transaction) {
      return { ok: false as const, reason: "not_found" as const };
    }

    if (expectedUserId && transaction.userId !== expectedUserId) {
      return { ok: false as const, reason: "forbidden" as const };
    }

    if (transaction.type !== "DEPOSIT" || transaction.amountKobo !== amountKobo) {
      return { ok: false as const, reason: "amount_mismatch" as const };
    }

    const transition = await tx.walletTransaction.updateMany({
      where: {
        id: transaction.id,
        type: "DEPOSIT",
        status: "PENDING",
        amountKobo,
      },
      data: { status: "COMPLETED" },
    });

    if (transition.count !== 1) {
      const current = await tx.walletTransaction.findUnique({
        where: { id: transaction.id },
        select: { status: true },
      });
      if (current?.status === "COMPLETED") {
        return { ok: true as const, alreadyCompleted: true as const };
      }
      return { ok: false as const, reason: "invalid_state" as const };
    }

    await tx.user.update({
      where: { id: transaction.userId },
      data: { walletBalanceKobo: { increment: amountKobo } },
    });

    return { ok: true as const, alreadyCompleted: false as const };
  });
}
