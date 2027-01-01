"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";

const inputClass =
  "mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

function usePost(path: string) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function post(body: Record<string, string>) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as { error?: string };
      if (response.ok) setDone(true);
      else setError(data.error ?? "Something went wrong");
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return { loading, error, setError, done, post };
}

// Read when the customer submits, so the page itself can stay static.
function linkToken() {
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

function ErrorBox({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-zinc-100">
      {message}
    </div>
  );
}

function SubmitButton({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? "Please wait…" : children}
    </button>
  );
}

function Success({ children, href, action }: { children: ReactNode; href: string; action: string }) {
  return (
    <div role="status" className="space-y-5">
      <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{children}</p>
      <Link href={href} className="block text-center text-sm font-semibold text-emerald-400 hover:text-emerald-300">
        {action}
      </Link>
    </div>
  );
}

export function ForgotPasswordForm() {
  const { loading, error, done, post } = usePost("/api/auth/forgot-password");
  if (done) {
    return (
      <Success href="/login" action="Back to sign in">
        If that email has an account, a reset link is on its way. Check your spam folder too.
      </Success>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void post({ email: String(new FormData(event.currentTarget).get("email") ?? "") });
      }}
    >
      <label className="block text-sm font-medium text-zinc-300">
        Email
        <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={inputClass} />
      </label>
      <ErrorBox message={error} />
      <SubmitButton loading={loading}>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const { loading, error, setError, done, post } = usePost("/api/auth/reset-password");
  if (done) {
    return (
      <Success href="/login" action="Sign in">
        Your password has been changed. Sign in with the new one.
      </Success>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const password = String(form.get("password") ?? "");
        if (password !== String(form.get("confirmation") ?? "")) {
          setError("The passwords do not match");
          return;
        }
        void post({ token: linkToken(), password });
      }}
    >
      {[
        { name: "password", label: "New password" },
        { name: "confirmation", label: "Repeat new password" },
      ].map((field) => (
        <label key={field.name} className="block text-sm font-medium text-zinc-300">
          {field.label}
          <input
            name={field.name}
            type="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            placeholder="••••••••"
            className={inputClass}
          />
        </label>
      ))}
      <ErrorBox message={error} />
      <SubmitButton loading={loading}>Change password</SubmitButton>
    </form>
  );
}

// A button, not an automatic request, because email scanners open links.
export function VerifyEmailForm() {
  const { loading, error, done, post } = usePost("/api/auth/verify-email");
  if (done) {
    return (
      <Success href="/wallet" action="Go to your wallet">
        Your email is confirmed. You can now add money to your wallet.
      </Success>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void post({ token: linkToken() });
      }}
    >
      <ErrorBox message={error} />
      <SubmitButton loading={loading}>Confirm email</SubmitButton>
    </form>
  );
}
