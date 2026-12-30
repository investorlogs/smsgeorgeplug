import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/session";
import { cancelFiveSimOrder, getLivePrice, purchaseFiveSimNumber } from "@/lib/vendor/fivesim";

const orderSchema = z.object({
  country: z.string().trim().min(2).max(80),
  service: z.string().trim().min(2).max(80),
});

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid order details" }, { status: 400 });
  }

  const { country, service } = parsed.data;
  let pricing;

  try {
    pricing = await getLivePrice(country, service);
  } catch (error) {
    console.error("Vendor price lookup failed", error);
    return NextResponse.json({ error: "Unable to get the current price. Please try again." }, { status: 502 });
  }

  if (!Number.isSafeInteger(pricing.totalChargedKobo) || pricing.totalChargedKobo <= 0) {
    console.error("Order price is not a valid positive Kobo amount", {
      country,
      service,
      totalChargedKobo: pricing.totalChargedKobo,
    });
    return NextResponse.json({ error: "Unable to get the current price. Please try again." }, { status: 502 });
  }

  const debitReference = `GP-DEBIT-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
  let debitResult;

  try {
    debitResult = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const debit = await tx.user.updateMany({
        where: {
          id: session.sub,
          walletBalanceKobo: { gte: pricing.totalChargedKobo },
        },
        data: { walletBalanceKobo: { decrement: pricing.totalChargedKobo } },
      });

      if (debit.count !== 1) {
        const user = await tx.user.findUnique({
          where: { id: session.sub },
          select: { id: true },
        });
        if (!user) return { ok: false as const, reason: "unauthorized" as const };
        return { ok: false as const, reason: "insufficient" as const };
      }

      await tx.walletTransaction.create({
        data: {
          userId: session.sub,
          type: "ORDER_DEBIT",
          amountKobo: pricing.totalChargedKobo,
          reference: debitReference,
          status: "COMPLETED",
        },
      });

      return { ok: true as const };
    });
  } catch (error) {
    console.error("Atomic wallet debit failed", error);
    return NextResponse.json({ error: "Unable to process wallet debit" }, { status: 500 });
  }

  if (!debitResult.ok) {
    if (debitResult.reason === "insufficient") {
      return NextResponse.json({ error: "Insufficient Balance" }, { status: 400 });
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let purchasedId: number | string | null = null;

  try {
    const purchase = await purchaseFiveSimNumber(country, service);
    purchasedId = purchase.id;

    const order = await prisma.numberOrder.create({
      data: {
        userId: session.sub,
        country,
        service,
        phoneNumber: purchase.phone,
        providerOrderId: String(purchase.id),
        vendorCostUsd: pricing.vendorCostUsd,
        vendorCostNgnKobo: pricing.vendorCostNgnKobo,
        profitKobo: pricing.profitKobo,
        totalChargedKobo: pricing.totalChargedKobo,
        status: "PENDING_CODE",
      },
    });

    return NextResponse.json({
      id: order.id,
      phoneNumber: order.phoneNumber,
      status: order.status,
      sellingPriceKobo: order.totalChargedKobo,
    }, { status: 201 });
  } catch (error) {
    console.error("5sim purchase failed — refunding", error);

    if (purchasedId) {
      try {
        await cancelFiveSimOrder(purchasedId);
      } catch (cancelError) {
        console.error("5sim cancellation failed", cancelError);
      }
    }

    const refundReference = `GP-REFUND-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;

    try {
      await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.user.update({
          where: { id: session.sub },
          data: { walletBalanceKobo: { increment: pricing.totalChargedKobo } },
        });

        await tx.walletTransaction.create({
          data: {
            userId: session.sub,
            type: "REFUND",
            amountKobo: pricing.totalChargedKobo,
            reference: refundReference,
            status: "COMPLETED",
          },
        });
      });
    } catch (refundError) {
      console.error("Order refund transaction failed", {
        userId: session.sub,
        debitReference,
        refundReference,
        amountKobo: pricing.totalChargedKobo,
        error: refundError,
      });

      return NextResponse.json(
        { error: "Number activation failed. If your balance was not restored, contact support." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { error: "Number activation failed or is unavailable. The amount was refunded." },
      { status: 502 },
    );
  }
}
