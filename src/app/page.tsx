import Link from "next/link";

const steps = [
	{
		number: "01",
		title: "Sign up & deposit",
		text: "Create your account and fund your wallet instantly in Naira.",
	},
	{
		number: "02",
		title: "Select service & buy",
		text: "Choose a country and service, then get a live virtual number in seconds.",
	},
	{
		number: "03",
		title: "Receive code instantly",
		text: "Watch incoming verification codes arrive in real time on your dashboard.",
	},
];

export default function Home() {
	return (
		<main className="relative min-h-[calc(100vh-72px)] overflow-hidden bg-zinc-950">
			<div
				aria-hidden="true"
				className="absolute left-1/2 top-[-18rem] h-[38rem] w-[38rem] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl"
			/>
			<div
				aria-hidden="true"
				className="absolute inset-0 opacity-[0.035]"
				style={{
					backgroundImage:
						"linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
					backgroundSize: "48px 48px",
				}}
			/>

			<div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pb-24 sm:pt-24">
				<section className="mx-auto max-w-4xl text-center">
					<div className="mx-auto inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs font-semibold text-emerald-300 sm:text-sm">
						<span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.9)]" />
						Fast, reliable virtual numbers
					</div>

					<h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
						Instant Virtual Numbers
						<span className="block text-emerald-400">&amp; SMS Codes</span>
					</h1>

					<p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">
						Buy virtual numbers, receive verification codes in real time, and
					 manage every order from one secure wallet.
					</p>

					<div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
						<Link
							href="/signup"
							className="inline-flex h-12 items-center justify-center rounded-xl bg-emerald-500 px-6 font-semibold text-zinc-950 transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
						>
							Get Started
						</Link>
						<Link
							href="/login"
							className="inline-flex h-12 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-6 font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800"
						>
							Login
						</Link>
					</div>

					<div className="mt-10 grid grid-cols-3 divide-x divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/60 py-4 backdrop-blur">
						<div className="px-2">
							<p className="text-lg font-bold text-white sm:text-2xl">
								Instant
							</p>
							<p className="mt-1 text-xs text-zinc-500 sm:text-sm">
								Number delivery
							</p>
						</div>
						<div className="px-2">
							<p className="text-lg font-bold text-white sm:text-2xl">Live</p>
							<p className="mt-1 text-xs text-zinc-500 sm:text-sm">
								OTP delivery
							</p>
						</div>
						<div className="px-2">
							<p className="text-lg font-bold text-white sm:text-2xl">
								Secure
							</p>
							<p className="mt-1 text-xs text-zinc-500 sm:text-sm">
								Wallet system
							</p>
						</div>
					</div>
				</section>

				<section
					className="mt-20 sm:mt-24"
					aria-labelledby="how-it-works"
				>
					<div className="text-center">
						<p className="text-sm font-semibold text-emerald-400">
							How it works
						</p>
						<h2
							id="how-it-works"
							className="mt-2 text-3xl font-bold text-white sm:text-4xl"
						>
							Three steps. One smooth flow.
						</h2>
					</div>

					<div className="mt-8 grid gap-4 md:grid-cols-3">
						{steps.map((step) => (
							<article
								key={step.number}
								className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 transition hover:-translate-y-1 hover:border-zinc-700"
							>
								<span className="text-sm font-bold text-emerald-400">
									{step.number}
								</span>
								<h3 className="mt-5 text-xl font-semibold text-white">
									{step.title}
								</h3>
								<p className="mt-3 leading-7 text-zinc-400">
									{step.text}
								</p>
							</article>
						))}
					</div>
				</section>
			</div>
		</main>
	);
}
