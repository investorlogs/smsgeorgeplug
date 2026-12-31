import { NextResponse } from "next/server";

import { parseTransactionId, verifyTransaction } from "@/lib/payment";
import { getCurrentSession } from "@/lib/session";
import { creditCompletedDeposit } from "@/lib/wallet-credit";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { transactionId?: unknown } | null;
  const transactionId = parseTransactionId(body?.transactionId);
  if (!transactionId) {
    return NextResponse.json({ error: "Invalid payment reference" }, { status: 400 });
  }

  try {
    const payment = await verifyTransaction(transactionId);
    if (!payment.success) {
      return NextResponse.json({ completed: false });
    }

    const result = await creditCompletedDeposit(payment.reference, payment.amountKobo, session.sub);
    if (!result.ok) {
      console.error("[wallet/deposit/verify] Paid transaction was not credited", {
        transactionId,
        reason: result.reason,
      });
      return NextResponse.json(
        { error: "This payment could not be matched to your deposit. Please contact support." },
        { status: result.reason === "forbidden" ? 403 : 409 },
      );
    }

    return NextResponse.json({ completed: true, alreadyCompleted: result.alreadyCompleted });
  } catch (error) {
    console.error("[wallet/deposit/verify] Failed to verify deposit", error);
    return NextResponse.json(
      { error: "We could not confirm your payment yet. If you were charged, your wallet will update shortly." },
      { status: 502 },
    );
  }
}
