import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WL Predictor – Will my waitlisted train ticket confirm?",
  description:
    "Check the chance that your waitlisted Indian Railways ticket gets confirmed, see why, and get alerts when it moves.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
