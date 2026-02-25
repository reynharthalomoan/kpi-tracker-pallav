import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";

export const metadata: Metadata = {
  title: "KPI Tracker",
  description: "Internal KPI Benchmarking & Tracking",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        <nav className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
            <Link href="/" className="font-semibold text-stone-900">
              KPI Tracker
            </Link>
            <Link href="/kpis" className="text-stone-600 hover:text-stone-900">
              KPI Entry
            </Link>
            <Link href="/bizops" className="text-stone-600 hover:text-stone-900">
              BizOps Client
            </Link>
          </div>
        </nav>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
