import { Sofia_Sans_Condensed, Instrument_Sans } from "next/font/google";
import "./globals.css";

const display = Sofia_Sans_Condensed({ subsets: ["latin"], weight: ["700", "800"], variable: "--f-display" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--f-body" });

export const metadata = {
  title: "Tederline leads",
  description: "Private lead tracker for Tederline.",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg" },
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
