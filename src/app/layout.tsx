import type { Metadata } from "next";
import Link from "next/link";
import { getAppUrl } from "@/lib/app-url";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: getAppUrl(),
  title: "Gscreen Rewards",
  description: "Earn rewards for eligible activities.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/">Gscreen Rewards</Link>
          <nav aria-label="Main navigation">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
          </nav>
        </header>
        {children}
        <footer>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="mailto:gscreen.gageai@gmail.com">gscreen.gageai@gmail.com</a>
        </footer>
      </body>
    </html>
  );
}
