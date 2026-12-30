import { NextResponse } from "next/server";

import { parsePaymentEvent, verifyPaymentSignature } from "@/lib/payment";
import { getCurrentSession } from "@/lib/session";
import { creditCompletedDeposit } from "@/lib/wallet-credit";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawBody = await request.text();
  if (!verifyPaymentSignature(rawBody, request.headers)) {
    return NextResponse.json({ error: "Invalid payment signature" }, { status: 401 });
  }

  const event = parsePaymentEvent(rawBody);
  if (!event) {
    return NextResponse.json({ error: "Invalid payment event" }, { status: 400 });
  }

  if (!event.success) {
    return NextResponse.json({ completed: false }, { status: 200 });
  }

  const result = await creditCompletedDeposit(event.reference, event.amountKobo, session.sub);
  if (!result.ok) {
    const status = result.reason === "forbidden" ? 403 : result.reason === "amount_mismatch" ? 400 : 404;
    const error =
      result.reason === "forbidden"
        ? "Forbidden"
        : result.reason === "amount_mismatch"
        ? "Payment amount mismatch"
        : "Payment transaction not found";
    return NextResponse.json({ error }, { status });
  }

  return NextResponse.json({ completed: true, alreadyCompleted: result.alreadyCompleted });
}
