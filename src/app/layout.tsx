import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Kopf } from "@/components/kopf";
import "./globals.css";

const barlow = localFont({
  variable: "--font-barlow",
  src: [
    { path: "./fonts/barlow-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/barlow-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/barlow-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/barlow-latin-700-normal.woff2", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: { default: "RS-Trainer", template: "%s · RS-Trainer" },
  description: "Prüfungsfragen für Rettungssanitäter in Nordrhein-Westfalen lernen und Prüfungen simulieren.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1219" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={`${barlow.variable} antialiased`}>
      <body className="min-h-dvh">
        <Kopf />
        <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-20 sm:px-6 sm:pt-10">{children}</main>
      </body>
    </html>
  );
}
