import Link from "next/link";

import { AuthForm } from "@/components/AuthForm";

export default function SignupPage() {
  return (
    <main className="flex min-h-[calc(100vh-73px)] items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl shadow-black/40 sm:p-8">
        <div className="mb-7">
          <p className="mb-2 text-sm font-semibold text-emerald-400">Get started</p>
          <h1 className="text-3xl font-bold tracking-tight text-white">Create your account</h1>
          <p className="mt-2 text-sm text-zinc-400">Start managing virtual numbers and wallet orders.</p>
        </div>
        <AuthForm mode="signup" />
        <p className="mt-6 text-center text-sm text-zinc-400">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-emerald-400 hover:text-emerald-300">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
