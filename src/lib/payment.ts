import "server-only";

import crypto from "node:crypto";

const API_URL = "https://api.flutterwave.com/v3";
const TIMEOUT_MS = 15_000;

export type VerifiedPayment = {
  reference: string;
  amountKobo: number;
  success: boolean;
};

function getSecretKey(): string {
  const key = process.env.FLUTTERWAVE_SECRET_KEY?.trim();
  if (!key) throw new Error("FLUTTERWAVE_SECRET_KEY is not configured");
  // On the live site a test key would let anyone fund a wallet with a test card.
  if (process.env.VERCEL_ENV === "production" && /^FLWSECK_TEST/i.test(key)) {
    throw new Error("FLUTTERWAVE_SECRET_KEY is a test key, which is not allowed in production");
  }
  return key;
}

async function flutterwaveFetch(path: string, init?: { method: "POST"; body: string }) {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${getSecretKey()}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const payload = (await response.json().catch(() => null)) as {
    status?: unknown;
    data?: Record<string, unknown> | null;
  } | null;

  if (!response.ok || payload?.status !== "success" || !payload.data) {
    throw new Error(`Flutterwave request failed (HTTP ${response.status})`);
  }
  return payload.data;
}

export async function createCheckout(input: {
  reference: string;
  amountKobo: number;
  email: string;
  name: string;
  redirectUrl: string;
}): Promise<string> {
  const data = await flutterwaveFetch("/payments", {
    method: "POST",
    body: JSON.stringify({
      tx_ref: input.reference,
      amount: input.amountKobo / 100, // Flutterwave amounts are in naira.
      currency: "NGN",
      redirect_url: input.redirectUrl,
      customer: { email: input.email, name: input.name },
      customizations: { title: "GeorgePlug wallet deposit" },
    }),
  });

  if (typeof data.link !== "string" || !data.link.startsWith("https://")) {
    throw new Error("Flutterwave did not return a checkout link");
  }
  return data.link;
}

// The only trusted source for a payment's status and amount. Browser redirects
// and webhook bodies are used just to learn which transaction to look up.
export async function verifyTransaction(transactionId: string): Promise<VerifiedPayment> {
  const data = await flutterwaveFetch(`/transactions/${encodeURIComponent(transactionId)}/verify`);
  const amount = Number(data.amount);

  return {
    reference: typeof data.tx_ref === "string" ? data.tx_ref : "",
    amountKobo: Math.round(amount * 100),
    success: data.status === "successful" && data.currency === "NGN" && amount > 0,
  };
}

export function parseTransactionId(value: unknown): string | null {
  const id = typeof value === "number" ? String(value) : value;
  return typeof id === "string" && /^\d{1,20}$/.test(id) ? id : null;
}

export function verifyWebhookSignature(headers: Headers): boolean {
  const secret = process.env.FLUTTERWAVE_SECRET_HASH?.trim();
  if (!secret || secret.length < 16) {
    console.error("[payment] FLUTTERWAVE_SECRET_HASH is missing or too short; rejecting webhook");
    return false;
  }
  const digest = (value: string) => crypto.createHash("sha256").update(value, "utf8").digest();
  return crypto.timingSafeEqual(digest(headers.get("verif-hash") ?? ""), digest(secret));
}
