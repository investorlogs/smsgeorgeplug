import { NextResponse } from "next/server";

import { parseTransactionId, verifyTransaction, verifyWebhookSignature } from "@/lib/payment";
import { creditCompletedDeposit } from "@/lib/wallet-credit";

export async function POST(request: Request) {
  if (!verifyWebhookSignature(request.headers)) {
    return NextResponse.json({ error: "Invalid payment signature" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    event?: unknown;
    data?: { id?: unknown } | null;
  } | null;

  if (body?.event !== "charge.completed") {
    return NextResponse.json({ received: true, completed: false });
  }

  const transactionId = parseTransactionId(body.data?.id);
  if (!transactionId) {
    return NextResponse.json({ error: "Invalid payment event" }, { status: 400 });
  }

  try {
    const payment = await verifyTransaction(transactionId);
    if (!payment.success) {
      return NextResponse.json({ received: true, completed: false });
    }

    const result = await creditCompletedDeposit(payment.reference, payment.amountKobo);
    if (!result.ok) {
      console.error("[wallet/webhook] Paid transaction was not credited", {
        transactionId,
        reference: payment.reference,
        reason: result.reason,
      });
      return NextResponse.json({ error: "Payment could not be matched" }, { status: 409 });
    }

    return NextResponse.json({ received: true, completed: true, alreadyCompleted: result.alreadyCompleted });
  } catch (error) {
    // A non-200 response makes Flutterwave retry the webhook.
    console.error("[wallet/webhook] Failed to process payment", error);
    return NextResponse.json({ error: "Unable to process payment event" }, { status: 500 });
  }
}
