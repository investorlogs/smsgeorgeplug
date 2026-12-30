import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";

import { LogoutButton } from "@/components/LogoutButton";
import { TelegramSupportButton } from "@/components/TelegramSupportButton";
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
              <Link
                href="/dashboard"
                className="hidden text-sm font-medium text-zinc-300 hover:text-white sm:block"
              >
                Dashboard
              </Link>
              <LogoutButton />
            </div>
          </nav>
        </header>
        {children}
        <TelegramSupportButton />
      </body>
    </html>
  );
}
