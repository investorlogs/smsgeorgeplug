import "server-only";

import crypto from "node:crypto";

export type PaymentEvent = {
  reference: string;
  amountKobo: number;
  success: boolean;
};

function timingSafeHexEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left.trim(), "utf8");
  const rightBuffer = Buffer.from(right.trim(), "utf8");
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

export function verifyPaymentSignature(rawBody: string, headers: Headers): boolean {
  const secret = process.env.PAYMENT_SECRET_KEY;
  if (!secret) return false;

  const provider = (process.env.PAYMENT_PROVIDER ?? "GENERIC").trim().toUpperCase();

  if (provider === "PAYSTACK") {
    const signature = headers.get("x-paystack-signature") ?? "";
    const expected = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");
    return timingSafeHexEquals(signature, expected);
  }

  if (provider === "FLUTTERWAVE") {
    const signature = headers.get("verif-hash") ?? "";
    return timingSafeHexEquals(signature, secret);
  }

  const signature =
    headers.get("x-georgeplug-signature") ??
    headers.get("x-webhook-signature") ??
    "";
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return timingSafeHexEquals(signature, expected);
}

export function parsePaymentEvent(rawBody: string): PaymentEvent | null {
  try {
    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const data =
      payload.data && typeof payload.data === "object"
        ? (payload.data as Record<string, unknown>)
        : payload;

    const reference =
      (typeof data.reference === "string" && data.reference) ||
      (typeof data.tx_ref === "string" && data.tx_ref) ||
      (typeof payload.reference === "string" && payload.reference) ||
      "";

    const rawAmount =
      data.amountKobo ??
      data.amount_kobo ??
      data.amount ??
      payload.amountKobo ??
      payload.amount;

    const amount = typeof rawAmount === "number" ? rawAmount : Number(rawAmount);

    const status =
      (typeof data.status === "string" && data.status) ||
      (typeof payload.status === "string" && payload.status) ||
      "";

    const success = ["completed", "success", "successful", "paid"].includes(status.toLowerCase()) ||
      payload.success === true;

    if (!reference || !Number.isSafeInteger(amount) || amount <= 0) return null;

    const provider = (process.env.PAYMENT_PROVIDER ?? "GENERIC").trim().toUpperCase();
    const amountKobo = provider === "FLUTTERWAVE" ? Math.round(amount * 100) : amount;

    return { reference, amountKobo, success };
  } catch {
    return null;
  }
}

export function buildCheckoutUrl(reference: string, amountKobo: number, origin: string): string {
  const baseUrl = process.env.PAYMENT_CHECKOUT_URL?.trim();
  if (!baseUrl) throw new Error("PAYMENT_CHECKOUT_URL is not configured");

  const url = new URL(baseUrl);
  url.searchParams.set("reference", reference);
  url.searchParams.set("amount", String(amountKobo));
  url.searchParams.set("callback_url", `${origin}/wallet?reference=${encodeURIComponent(reference)}`);
  return url.toString();
}
