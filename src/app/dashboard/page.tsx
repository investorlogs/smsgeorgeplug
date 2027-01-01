"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { SearchableCombobox, type ComboboxOption } from "@/components/SearchableCombobox";

function formatNaira(kobo: number) {
	return new Intl.NumberFormat("en-NG", {
		style: "currency",
		currency: "NGN",
		minimumFractionDigits: 2,
	}).format(kobo / 100);
}

async function copyText(value: string) {
	await navigator.clipboard.writeText(value);
}

export default function DashboardPage() {
	const [country, setCountry] = useState("");
	const [service, setService] = useState("");
	const [countries, setCountries] = useState<ComboboxOption[]>([]);
	const [services, setServices] = useState<ComboboxOption[]>([]);
	const [loadingCountries, setLoadingCountries] = useState(true);
	const [loadingServices, setLoadingServices] = useState(false);
	const [priceKobo, setPriceKobo] = useState<number | null>(null);
	const [loadingPrice, setLoadingPrice] = useState(true);
	const [buying, setBuying] = useState(false);
	const [phoneNumber, setPhoneNumber] = useState("");
	const [orderId, setOrderId] = useState("");
	const [code, setCode] = useState("");
	const [polling, setPolling] = useState(false);
	const [error, setError] = useState("");
	const [copied, setCopied] = useState("");

	function selectService(slug: string) {
		if (slug === service) return;
		setService(slug);
		setPriceKobo(null);
		setLoadingPrice(true);
		setError("");
	}

	function selectCountry(slug: string) {
		if (slug === country) return;
		setCountry(slug);
		setServices([]);
		setService("");
		setPriceKobo(null);
		setLoadingServices(true);
		setLoadingPrice(true);
		setError("");
	}

	useEffect(() => {
		const controller = new AbortController();

		async function loadCountries() {
			try {
				const response = await fetch("/api/catalog/countries", {
					cache: "no-store",
					signal: controller.signal,
				});
				const data = await response.json();
				if (!response.ok) throw new Error(data.error ?? "Unable to load countries");

				const options = (data.countries as Array<{ slug: string; name: string }>).map((item) => ({
					slug: item.slug,
					name: item.name,
				}));
				setCountries(options);
				if (options.length > 0) {
					setLoadingServices(true);
					setCountry(options.find((item) => item.slug === "england")?.slug ?? options[0].slug);
				}
			} catch (caught) {
				if (!(caught instanceof DOMException && caught.name === "AbortError")) {
					setError(caught instanceof Error ? caught.message : "Unable to load countries");
					setLoadingPrice(false);
				}
			} finally {
				if (!controller.signal.aborted) setLoadingCountries(false);
			}
		}

		void loadCountries();
		return () => controller.abort();
	}, []);

	useEffect(() => {
		if (!country) return;

		const controller = new AbortController();

		async function loadServices() {
			try {
				const response = await fetch(
					`/api/catalog/services?country=${encodeURIComponent(country)}`,
					{ cache: "no-store", signal: controller.signal },
				);
				const data = await response.json();
				if (!response.ok) throw new Error(data.error ?? "Unable to load services");

				const options = (data.services as Array<{ slug: string; name: string; qty: number; priceUsd: number }>).map((item) => ({
					slug: item.slug,
					name: item.name,
					qty: item.qty,
					priceUsd: item.priceUsd,
				}));
				setServices(options);
				if (options.length > 0) {
					setService(options.find((item) => item.slug === "telegram")?.slug ?? options[0].slug);
				}
			} catch (caught) {
				if (!(caught instanceof DOMException && caught.name === "AbortError")) {
					setError(caught instanceof Error ? caught.message : "Unable to load services");
					setLoadingPrice(false);
				}
			} finally {
				if (!controller.signal.aborted) setLoadingServices(false);
			}
		}

		void loadServices();
		return () => controller.abort();
	}, [country]);

	useEffect(() => {
		if (!country || !service) return;

		const controller = new AbortController();

		async function loadPrice() {
			try {
				const response = await fetch(
					`/api/orders/prices?country=${encodeURIComponent(country)}&service=${encodeURIComponent(service)}`,
					{ cache: "no-store", signal: controller.signal },
				);
				const data = await response.json();
				if (!response.ok) throw new Error(data.error ?? "Unable to load price");
				setPriceKobo(data.sellingPriceKobo);
			} catch (caught) {
				if (!(caught instanceof DOMException && caught.name === "AbortError")) {
					setError(caught instanceof Error ? caught.message : "Unable to load price");
				}
			} finally {
				if (!controller.signal.aborted) setLoadingPrice(false);
			}
		}

		void loadPrice();
		return () => controller.abort();
	}, [country, service]);

	async function buyNumber() {
		setBuying(true);
		setError("");
		setPhoneNumber("");
		setCode("");
		setOrderId("");

		try {
			const response = await fetch("/api/orders/number", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ country, service }),
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error ?? "Unable to buy number");

			setPhoneNumber(data.phoneNumber);
			setOrderId(data.id);
			setPolling(true);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Unable to buy number");
		} finally {
			setBuying(false);
		}
	}

	useEffect(() => {
		if (!orderId || !polling) return;

		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;

		async function poll() {
			try {
				const response = await fetch(
					`/api/orders/${encodeURIComponent(orderId)}/code`,
					{ cache: "no-store" },
				);
				const data = await response.json();
				if (!response.ok) throw new Error(data.error ?? "Unable to check SMS code");

				if (data.code) {
					setCode(data.code);
					setPolling(false);
					stopped = true;
				} else if (data.status === "EXPIRED" || data.status === "CANCELLED") {
					setPhoneNumber("");
					setOrderId("");
					setPolling(false);
					stopped = true;
					setError("No code arrived for this number, so the full amount was refunded to your wallet.");
				}
			} catch (caught) {
				if (!stopped) {
					setError(caught instanceof Error ? caught.message : "Unable to check SMS code");
				}
			}

			if (!stopped) timer = setTimeout(poll, 2500);
		}

		void poll();
		return () => {
			stopped = true;
			if (timer) clearTimeout(timer);
		};
	}, [orderId, polling]);

	async function copy(value: string, label: string) {
		await copyText(value);
		setCopied(label);
		setTimeout(() => setCopied(""), 1500);
	}

	return (
		<main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
			<div className="mb-8 flex items-end justify-between gap-4">
				<div>
					<p className="text-sm font-semibold text-emerald-400">Instant SMS numbers</p>
					<h1 className="mt-1 text-3xl font-bold text-white">Buy a number</h1>
				</div>
				<Link
					href="/wallet"
					className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-zinc-500"
				>
					Wallet
				</Link>
			</div>

			{error && (
				<div
					role="alert"
					className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
				>
					{error}
				</div>
			)}

			<section className="grid gap-6 lg:grid-cols-[420px_1fr]">
				<div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6">
					<SearchableCombobox
						label="Country"
						placeholder={loadingCountries ? "Loading countries…" : "Select country"}
						options={countries}
						value={country}
						onChange={selectCountry}
						disabled={loadingCountries || countries.length === 0}
					/>

					<div className="mt-5">
						<SearchableCombobox
							label="Service"
							placeholder={loadingServices ? "Loading services…" : "Select service"}
							options={services}
							value={service}
							onChange={selectService}
							disabled={loadingServices || !country || services.length === 0}
						/>
					</div>

					<div className="mt-5 flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
						<span className="text-sm text-zinc-400">Instant price</span>
						<div className="text-right">
							<span className="block text-lg font-bold text-white">
								{loadingPrice
									? "Checking…"
									: priceKobo
										? formatNaira(priceKobo)
										: "Unavailable"}
							</span>
						</div>
					</div>

					<button
						type="button"
						onClick={buyNumber}
						disabled={buying || loadingPrice || !priceKobo}
						className="mt-5 w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
					>
						{buying ? "Purchasing…" : "Buy Number"}
					</button>
				</div>

				<div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6">
					{!phoneNumber ? (
						<div className="flex min-h-72 items-center justify-center text-center">
							<div>
								<div className="mx-auto h-12 w-12 rounded-full border-4 border-zinc-800 border-t-emerald-500" />
								<p className="mt-4 text-sm text-zinc-500">
									Select a service, then purchase a number
								</p>
							</div>
						</div>
					) : (
						<div>
							<p className="text-sm font-medium text-zinc-400">Phone number</p>
							<div className="mt-2 flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:flex-row sm:items-center sm:justify-between">
								<span className="text-xl font-bold tracking-wide text-white">
									{phoneNumber}
								</span>
								<button
									type="button"
									onClick={() => copy(phoneNumber, "Number")}
									className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-200 hover:border-zinc-500"
								>
									{copied === "Number" ? "Copied!" : "Copy Number"}
								</button>
							</div>

							<div className="mt-6">
								<p className="text-sm font-medium text-zinc-400">SMS code</p>
								<div className="mt-2 flex min-h-20 items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
									{code ? (
										<>
											<span className="text-3xl font-bold tracking-[0.35em] text-emerald-400">
												{code}
											</span>
											<button
												type="button"
												onClick={() => copy(code, "Code")}
												className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-200 hover:border-zinc-500"
											>
												{copied === "Code" ? "Copied!" : "Copy Code"}
											</button>
										</>
									) : (
										<div className="flex items-center gap-3 text-zinc-400">
											<span className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-700 border-t-emerald-500" />
											Waiting for live SMS code…
										</div>
									)}
								</div>
							</div>
						</div>
					)}
				</div>
			</section>
		</main>
	);
}
