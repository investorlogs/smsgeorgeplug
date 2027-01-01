import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/AccountForms";

export const metadata: Metadata = {
  title: "Choose a new password | GeorgePlug",
  referrer: "no-referrer",
  robots: { index: false },
};

export default function Page() {
  return (
    <main className="flex min-h-[calc(100vh-73px)] items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl shadow-black/40 sm:p-8">
        <div className="mb-7">
          <h1 className="text-3xl font-bold tracking-tight text-white">Choose a new password</h1>
          <p className="mt-2 text-sm text-zinc-400">This signs you out on every other device.</p>
        </div>
        <ResetPasswordForm />
      </section>
    </main>
  );
}
