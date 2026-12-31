import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";

import { LogoutButton } from "@/components/LogoutButton";
import { TelegramSupportButton } from "@/components/TelegramSupportButton";
import { getCurrentSession } from "@/lib/session";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GeorgePlug",
  description: "Virtual numbers and SMS verification",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-950 pb-24 text-zinc-100">
        <header className="border-b border-zinc-800 bg-zinc-950/95">
          <nav className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link
              href="/"
              className="text-lg font-bold tracking-tight text-white"
            >
              George<span className="text-emerald-400">Plug</span>
            </Link>
            <div className="flex items-center gap-2 sm:gap-3">
              <Suspense fallback={<div aria-hidden="true" className="h-9 w-28" />}>
                <HeaderActions />
              </Suspense>
            </div>
          </nav>
        </header>
        {children}
        <TelegramSupportButton />
      </body>
    </html>
  );
}

async function HeaderActions() {
  const session = await getCurrentSession();

  if (session) {
    return (
      <>
        <Link
          href="/dashboard"
          className="hidden text-sm font-medium text-zinc-300 hover:text-white sm:block"
        >
          Dashboard
        </Link>
        <Link href="/orders" className="text-sm font-medium text-zinc-300 hover:text-white">
          Orders
        </Link>
        <LogoutButton />
      </>
    );
  }

  return (
    <>
      <Link href="/login" className="text-sm font-medium text-zinc-300 hover:text-white">
        Login
      </Link>
      <Link
        href="/signup"
        className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
      >
        Get Started
      </Link>
    </>
  );
}
