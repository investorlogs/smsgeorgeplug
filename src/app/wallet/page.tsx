"use client";

import { useEffect, useState, type FormEvent } from "react";

type Transaction = {
  id: string;
  type: "DEPOSIT" | "ORDER_DEBIT" | "REFUND";
  amountKobo: number;
  reference: string;
  status: "PENDING" | "COMPLETED" | "FAILED";
  createdAt: string;
};

const presets = [200000, 500000, 1000000, 2000000];

function formatNaira(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(kobo / 100);
}

async function parseJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();

  if (!text.trim()) {
    throw new Error(
      response.ok
        ? "The server returned an empty response"
        : `Request failed with status ${response.status}`,
    );
  }

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      `The server returned non-JSON content (HTTP ${response.status}).`,
    );
  }
}

export default function WalletPage() {
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [amountKobo, setAmountKobo] = useState(200000);
  const [customAmount, setCustomAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [depositing, setDepositing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [emailVerified, setEmailVerified] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    async function loadWallet() {
      try {
        const response = await fetch("/api/wallet", { cache: "no-store" });
        const data = await parseJsonResponse(response);

        if (!response.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Unable to load wallet");
        }

        setBalance(typeof data.walletBalanceKobo === "number" ? data.walletBalanceKobo : 0);
        setTransactions(Array.isArray(data.transactions) ? (data.transactions as Transaction[]) : []);
        setEmailVerified(data.emailVerified !== false);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to load wallet");
      } finally {
        setLoading(false);
      }
    }

    // Flutterwave returns the customer here with ?status, ?tx_ref and ?transaction_id.
    // The server confirms the payment with Flutterwave before crediting anything.
    async function confirmPayment(transactionId: string) {
      try {
        const response = await fetch("/api/wallet/deposit/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transactionId }),
        });
        const data = await parseJsonResponse(response);
        if (!response.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Unable to confirm payment");
        }
        setNotice(
          data.completed === true
            ? "Payment received. Your wallet has been credited."
            : "This payment has not completed. If you were charged, your wallet will update shortly.",
        );
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to confirm payment");
      }
    }

    async function start() {
      const params = new URLSearchParams(window.location.search);
      const transactionId = params.get("transaction_id");
      const returned = params.has("tx_ref");
      if (returned) window.history.replaceState(null, "", "/wallet");

      if (transactionId) await confirmPayment(transactionId);
      await loadWallet();
      if (returned && !transactionId) setNotice("Payment was not completed. Nothing was added to your wallet.");
    }

    void start();
  }, []);

  async function resendVerification() {
    setSendingEmail(true);
    setError("");
    try {
      const response = await fetch("/api/auth/resend-verification", { method: "POST" });
      const data = await parseJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Unable to send the email");
      if (data.verified === true) setEmailVerified(true);
      else setNotice("Email sent. Open it and press Confirm email, then refresh this page. Check your spam folder too.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send the email");
    } finally {
      setSendingEmail(false);
    }
  }

  function selectPreset(kobo: number) {
    setAmountKobo(kobo);
    setCustomAmount("");
  }

  function updateCustom(value: string) {
    setCustomAmount(value);
    const naira = Number(value);
    if (Number.isFinite(naira) && naira >= 0) {
      setAmountKobo(Math.round(naira * 100));
    }
  }

  async function deposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDepositing(true);
    setError("");

    try {
      const response = await fetch("/api/wallet/deposit/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountKobo }),
      });
      const data = await parseJsonResponse(response);

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Unable to initialize deposit");
      }

      if (typeof data.checkoutUrl !== "string" || !data.checkoutUrl) {
        throw new Error("Payment checkout URL was not returned");
      }

      window.location.assign(data.checkoutUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to initialize deposit");
      setDepositing(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-400">Customer wallet</p>
          <h1 className="mt-1 text-3xl font-bold text-white">Wallet</h1>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-5 py-4 sm:min-w-64">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Available balance</p>
          <p className="mt-1 text-2xl font-bold text-white">{loading ? "Loading…" : formatNaira(balance)}</p>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {!emailVerified && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <span>Confirm your email address before adding money. We sent you a link when you signed up.</span>
          <button
            type="button"
            onClick={resendVerification}
            disabled={sendingEmail}
            className="shrink-0 rounded-lg bg-amber-400 px-3 py-2 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-60"
          >
            {sendingEmail ? "Sending…" : "Send the link again"}
          </button>
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <form onSubmit={deposit} className="h-fit rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-white">Fund wallet</h2>
          <p className="mt-1 text-sm text-zinc-400">Minimum deposit: ₦500</p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            {presets.map((kobo) => (
              <button
                key={kobo}
                type="button"
                onClick={() => selectPreset(kobo)}
                className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                  !customAmount && amountKobo === kobo
                    ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                    : "border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-zinc-500"
                }`}
              >
                {formatNaira(kobo)}
              </button>
            ))}
          </div>

          <label className="mt-5 block text-sm font-medium text-zinc-300">
            Custom amount (₦)
            <input
              type="number"
              inputMode="decimal"
              min="500"
              step="1"
              value={customAmount}
              onChange={(event) => updateCustom(event.target.value)}
              className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-zinc-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              placeholder="500"
            />
          </label>

          <button
            type="submit"
            disabled={depositing || !emailVerified || amountKobo < 50000}
            className="mt-5 w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {depositing ? "Opening checkout…" : `Deposit ${formatNaira(amountKobo)}`}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="border-b border-zinc-800 px-5 py-4">
            <h2 className="font-semibold text-white">Transaction history</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-zinc-950/60 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Amount</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => (
                  <tr key={transaction.id} className="border-t border-zinc-800 text-zinc-300">
                    <td className="px-5 py-4 font-mono text-xs text-zinc-400">{transaction.reference}</td>
                    <td className="px-5 py-4">{transaction.type.replace("_", " ")}</td>
                    <td className="px-5 py-4 font-semibold text-white">{formatNaira(transaction.amountKobo)}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          transaction.status === "COMPLETED"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : transaction.status === "PENDING"
                              ? "bg-amber-500/15 text-amber-400"
                              : "bg-red-500/15 text-red-400"
                        }`}
                      >
                        {transaction.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-zinc-400">
                      {new Date(transaction.createdAt).toLocaleDateString("en-NG")}
                    </td>
                  </tr>
                ))}
                {!loading && transactions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-zinc-500">
                      No transactions yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </main>
  );
}
