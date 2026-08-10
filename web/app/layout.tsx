import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Leafs Legend — the Blue & White streak game",
  description:
    "Shown an NHL player, guess whether they ever played a game for the Toronto Maple Leafs. Build a streak; one miss ends the run.",
};

export const viewport: Viewport = {
  themeColor: "#0b2350",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
