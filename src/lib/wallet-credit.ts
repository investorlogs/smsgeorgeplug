import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export async function creditCompletedDeposit(reference: string, amountKobo: number, expectedUserId?: string) {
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

    if (transaction.status === "COMPLETED") {
      return { ok: true as const, alreadyCompleted: true as const };
    }

    if (transaction.amountKobo !== amountKobo) {
      return { ok: false as const, reason: "amount_mismatch" as const };
    }

    await tx.walletTransaction.update({
      where: { id: transaction.id },
      data: { status: "COMPLETED" },
    });

    await tx.user.update({
      where: { id: transaction.userId },
      data: { walletBalanceKobo: { increment: amountKobo } },
    });

    return { ok: true as const, alreadyCompleted: false as const };
  });
}
