"use client";

import { useEffect, useState, type FormEvent } from "react";

type CompletedOrder = {
  id: string;
  buyerEmail: string;
  buyerName: string;
  service: string;
  vendorCostNgnKobo: number;
  profitEarnedKobo: number;
  totalChargedKobo: number;
  status: "COMPLETED";
  phoneNumber: string;
  createdAt: string;
};

type Overview = {
  totalProfitKobo: number;
  totalVendorCostKobo: number;
  totalCustomerDepositsKobo: number;
  completedOrders: CompletedOrder[];
  settings: {
    usdToNgnRate: number;
    profitMarkupKobo: number;
  };
};

function formatNaira(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(kobo / 100);
}

export default function AdminPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [usdRate, setUsdRate] = useState("1600");
  const [markupNaira, setMarkupNaira] = useState("1000");

  async function loadOverview() {
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load admin overview");

      setOverview(data);
      setUsdRate(String(data.settings.usdToNgnRate));
      setMarkupNaira(String(data.settings.profitMarkupKobo / 100));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load admin overview");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function start() {
      await loadOverview();
    }

    void start();
  }, []);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const usdToNgnRate = Number(usdRate);
    const profitMarkupKobo = Math.round(Number(markupNaira) * 100);

    if (!Number.isInteger(usdToNgnRate) || usdToNgnRate <= 0) {
      setError("Enter a valid integer USD-to-NGN exchange rate");
      setSaving(false);
      return;
    }

    if (!Number.isSafeInteger(profitMarkupKobo) || profitMarkupKobo < 0) {
      setError("Enter a valid profit markup in Naira");
      setSaving(false);
      return;
    }

    try {
      const response = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usdToNgnRate, profitMarkupKobo }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save settings");

      setUsdRate(String(data.usdToNgnRate));
      setMarkupNaira(String(data.profitMarkupKobo / 100));
      setMessage("Pricing settings updated instantly");
      await loadOverview();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save settings");
    } finally {
      setSaving(false);
    }
  }

  const cards = overview
    ? [
        { label: "Total realized profit", value: formatNaira(overview.totalProfitKobo), accent: "text-emerald-400" },
        { label: "Service costs", value: formatNaira(overview.totalVendorCostKobo), accent: "text-sky-400" },
        { label: "Customer deposits", value: formatNaira(overview.totalCustomerDepositsKobo), accent: "text-violet-400" },
      ]
    : [];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <p className="text-sm font-semibold text-emerald-400">Owner console</p>
        <h1 className="mt-1 text-3xl font-bold text-white">Admin dashboard</h1>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div role="status" className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {loading
          ? [1, 2, 3].map((item) => (
              <div key={item} className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900" />
            ))
          : cards.map((card) => (
              <div key={card.label} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                <p className="text-sm text-zinc-400">{card.label}</p>
                <p className={`mt-2 text-2xl font-bold ${card.accent}`}>{card.value}</p>
              </div>
            ))}
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
        <form onSubmit={saveSettings} className="h-fit rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-white">Live pricing controls</h2>
          <p className="mt-1 text-sm text-zinc-400">Changes apply without redeployment.</p>

          <label className="mt-5 block text-sm font-medium text-zinc-300">
            USD to NGN rate
            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={usdRate}
              onChange={(event) => setUsdRate(event.target.value)}
              className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-zinc-100 outline-none focus:border-emerald-500"
              placeholder="1600"
            />
          </label>

          <label className="mt-5 block text-sm font-medium text-zinc-300">
            Profit markup (₦)
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="100"
              value={markupNaira}
              onChange={(event) => setMarkupNaira(event.target.value)}
              className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-zinc-100 outline-none focus:border-emerald-500"
              placeholder="1000"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="mt-5 w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving…" : "Apply pricing"}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="border-b border-zinc-800 px-5 py-4">
            <h2 className="font-semibold text-white">Completed orders</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-zinc-950/60 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Order ID</th>
                  <th className="px-5 py-3 font-medium">Buyer</th>
                  <th className="px-5 py-3 font-medium">Service</th>
                  <th className="px-5 py-3 font-medium">Service cost</th>
                  <th className="px-5 py-3 font-medium">Profit</th>
                  <th className="px-5 py-3 font-medium">Charged</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {overview?.completedOrders.map((order) => (
                  <tr key={order.id} className="border-t border-zinc-800 text-zinc-300">
                    <td className="px-5 py-4 font-mono text-xs text-zinc-400">{order.id}</td>
                    <td className="px-5 py-4">
                      <span className="block text-zinc-200">{order.buyerEmail}</span>
                      {order.buyerName && <span className="block text-xs text-zinc-500">{order.buyerName}</span>}
                    </td>
                    <td className="px-5 py-4">{order.service}</td>
                    <td className="px-5 py-4">{formatNaira(order.vendorCostNgnKobo)}</td>
                    <td className="px-5 py-4 font-semibold text-emerald-400">{formatNaira(order.profitEarnedKobo)}</td>
                    <td className="px-5 py-4 font-semibold text-white">{formatNaira(order.totalChargedKobo)}</td>
                    <td className="px-5 py-4">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {!loading && overview?.completedOrders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-zinc-500">
                      No completed orders yet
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
