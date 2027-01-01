import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { createCheckout } from "@/lib/payment";
import { getCurrentSession } from "@/lib/session";

const depositSchema = z.object({
  amountKobo: z.number().int("Amount must be in whole Kobo").min(50000, "Minimum deposit is ₦500").max(100000000, "Maximum deposit is ₦1,000,000"),
});

export async function POST(request: Request) {
  try {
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

    const parsed = depositSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid deposit amount" },
        { status: 400 },
      );
    }

    const { amountKobo } = parsed.data;

    const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { emailVerifiedAt: true } });
    if (!user?.emailVerifiedAt) {
      return NextResponse.json({ error: "Please confirm your email address before adding money." }, { status: 403 });
    }

    const reference = `GP-${Date.now()}-${crypto.randomBytes(12).toString("hex")}`;

    try {
      await prisma.walletTransaction.create({
        data: {
          userId: session.sub,
          type: "DEPOSIT",
          amountKobo,
          reference,
          status: "PENDING",
        },
      });
    } catch (error) {
      const extended = error as Error & { code?: string; meta?: unknown };

      if (process.env.NODE_ENV !== "production") {
        console.error("[wallet/deposit/init] Failed to create transaction", {
          code: extended.code,
          meta: extended.meta,
          message: extended.message,
          stack: extended.stack,
        });
      }

      return NextResponse.json(
        { error: "Unable to create the pending deposit. Please try again." },
        { status: 500 },
      );
    }

    try {
      const checkoutUrl = await createCheckout({
        reference,
        amountKobo,
        email: session.email,
        name: session.name,
        redirectUrl: `${new URL(request.url).origin}/wallet`,
      });
      return NextResponse.json({ reference, amountKobo, checkoutUrl }, { status: 201 });
    } catch (error) {
      try {
        await prisma.walletTransaction.update({
          where: { reference },
          data: { status: "FAILED" },
        });
      } catch (updateError) {
        console.error("[wallet/deposit/init] Failed to mark transaction FAILED", updateError);
      }

      console.error("[wallet/deposit/init] Could not create checkout", error);

      return NextResponse.json({ error: "Payments are unavailable right now. Please try again later." }, { status: 503 });
    }
  } catch (error) {
    const extended = error as Error & { code?: string; meta?: unknown };

    if (process.env.NODE_ENV !== "production") {
      console.error("[wallet/deposit/init] Unexpected failure", {
        code: extended.code,
        meta: extended.meta,
        message: extended.message,
        stack: extended.stack,
      });
    }

    return NextResponse.json(
      { error: "Unable to initialize deposit. Please try again." },
      { status: 500 },
    );
  }
}
