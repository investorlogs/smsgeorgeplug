"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Order = {
  id: string;
  country: string;
  service: string;
  phoneNumber: string;
  code: string | null;
  totalChargedKobo: number;
  status: "PENDING_CODE" | "COMPLETED" | "CANCELLED" | "EXPIRED";
  createdAt: string;
};

const POLL_MS = 5000;

const statusStyles: Record<Order["status"], { label: string; className: string }> = {
  PENDING_CODE: { label: "Waiting for code", className: "bg-amber-500/15 text-amber-400" },
  COMPLETED: { label: "Completed", className: "bg-emerald-500/15 text-emerald-400" },
  CANCELLED: { label: "Cancelled, refunded", className: "bg-zinc-500/15 text-zinc-300" },
  EXPIRED: { label: "No code, refunded", className: "bg-zinc-500/15 text-zinc-300" },
};

function formatNaira(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      let keepPolling = true;

      try {
        const response = await fetch("/api/orders", { cache: "no-store", signal: controller.signal });
        const data = (await response.json()) as { orders?: Order[]; error?: string };
        if (!response.ok || !data.orders) throw new Error(data.error ?? "Unable to load your orders");

        setOrders(data.orders);
        setError("");
        keepPolling = data.orders.some((order) => order.status === "PENDING_CODE");
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Unable to load your orders");
      }

      if (keepPolling && !controller.signal.aborted) timer = setTimeout(load, POLL_MS);
    }

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-400">Your numbers</p>
          <h1 className="mt-1 text-3xl font-bold text-white">Orders</h1>
        </div>
        <Link
          href="/dashboard"
          className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          Buy a number
        </Link>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <section className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-zinc-950/60 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-5 py-3 font-medium">Service</th>
              <th className="px-5 py-3 font-medium">Number</th>
              <th className="px-5 py-3 font-medium">Code</th>
              <th className="px-5 py-3 font-medium">Price</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {orders?.map((order) => (
              <tr key={order.id} className="border-t border-zinc-800 text-zinc-300">
                <td className="px-5 py-4 capitalize">
                  <span className="font-semibold text-white">{order.service}</span>
                  <span className="block text-xs text-zinc-500">{order.country}</span>
                </td>
                <td className="px-5 py-4 font-mono">{order.phoneNumber}</td>
                <td className="px-5 py-4 font-mono font-bold text-emerald-400">{order.code ?? "—"}</td>
                <td className="px-5 py-4">{formatNaira(order.totalChargedKobo)}</td>
                <td className="px-5 py-4">
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[order.status].className}`}>
                    {statusStyles[order.status].label}
                  </span>
                </td>
                <td className="px-5 py-4 text-zinc-400">
                  {new Date(order.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                </td>
              </tr>
            ))}
            {(orders === null || orders.length === 0) && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-zinc-500">
                  {orders ? "No orders yet" : error ? "Orders could not be loaded" : "Loading…"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
