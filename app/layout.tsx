import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { SessionProvider } from "@/components/Session";
import { Shell } from "@/components/Shell";
import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--body" });
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--display" });

export const metadata: Metadata = {
  title: "LinksLog",
  description: "Log the golf courses you play, stamp your passport, and plan the next round with friends.",
};
export const viewport: Viewport = { themeColor: "#17402b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body><SessionProvider><Shell>{children}</Shell></SessionProvider></body>
    </html>
  );
}
