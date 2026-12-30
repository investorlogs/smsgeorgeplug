import { NextResponse } from "next/server";

import { parsePaymentEvent, verifyPaymentSignature } from "@/lib/payment";
import { creditCompletedDeposit } from "@/lib/wallet-credit";

export async function POST(request: Request) {
  const rawBody = await request.text();

  if (!verifyPaymentSignature(rawBody, request.headers)) {
    return NextResponse.json({ error: "Invalid payment signature" }, { status: 401 });
  }

  const event = parsePaymentEvent(rawBody);
  if (!event) {
    return NextResponse.json({ error: "Invalid payment event" }, { status: 400 });
  }

  if (!event.success) {
    return NextResponse.json({ received: true, completed: false }, { status: 200 });
  }

  let result;
  try {
    result = await creditCompletedDeposit(event.reference, event.amountKobo);
  } catch (error) {
    console.error("[wallet/webhook] Failed to credit deposit", error);
    return NextResponse.json({ error: "Unable to process payment event" }, { status: 500 });
  }

  if (!result.ok) {
    if (result.reason === "amount_mismatch") {
      return NextResponse.json({ error: "Payment amount mismatch" }, { status: 400 });
    }
    if (result.reason === "invalid_state") {
      return NextResponse.json({ error: "Payment transaction is not payable" }, { status: 409 });
    }
    return NextResponse.json({ error: "Payment transaction not found" }, { status: 404 });
  }

  return NextResponse.json({ received: true, completed: true, alreadyCompleted: result.alreadyCompleted }, { status: 200 });
}
