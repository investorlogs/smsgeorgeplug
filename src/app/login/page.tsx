import Link from "next/link";

import { AuthForm } from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-[calc(100vh-73px)] items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl shadow-black/40 sm:p-8">
        <div className="mb-7">
          <p className="mb-2 text-sm font-semibold text-emerald-400">Welcome back</p>
          <h1 className="text-3xl font-bold tracking-tight text-white">Sign in to GeorgePlug</h1>
          <p className="mt-2 text-sm text-zinc-400">Use your email and password to continue.</p>
        </div>
        <AuthForm mode="login" />
        <p className="mt-4 text-center text-sm">
          <Link href="/forgot-password" className="text-zinc-400 hover:text-white">Forgot your password?</Link>
        </p>
        <p className="mt-6 text-center text-sm text-zinc-400">
          New to GeorgePlug?{" "}
          <Link href="/signup" className="font-semibold text-emerald-400 hover:text-emerald-300">Create account</Link>
        </p>
      </section>
    </main>
  );
}
