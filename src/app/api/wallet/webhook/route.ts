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

  const result = await creditCompletedDeposit(event.reference, event.amountKobo);

  if (!result.ok) {
    if (result.reason === "amount_mismatch") {
      return NextResponse.json({ error: "Payment amount mismatch" }, { status: 400 });
    }
    return NextResponse.json({ error: "Payment transaction not found" }, { status: 404 });
  }

  return NextResponse.json({ received: true, completed: true, alreadyCompleted: result.alreadyCompleted }, { status: 200 });
}
