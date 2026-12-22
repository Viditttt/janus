import { Suspense } from "react";
import type { Metadata } from "next";
import NavBar from "@/components/NavBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Janus — Deal & Investor Tracker",
  description:
    "Plain, direct pitch deck analyzer, investor matcher, and deal tracker.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full text-stone-900 antialiased">
        <Suspense
          fallback={
            <header className="h-14 border-b border-stone-200/80 bg-white/85" />
          }
        >
          <NavBar />
        </Suspense>
        <main className="mx-auto max-w-5xl px-4 py-7">{children}</main>
      </body>
    </html>
  );
}
