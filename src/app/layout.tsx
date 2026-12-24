import type { Metadata, Viewport } from "next";
import { COMPANY } from "@/lib/company";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Vercel sets VERCEL_PROJECT_PRODUCTION_URL (e.g. abirami-home-furniture.vercel.app); locally it's localhost.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";
const description = "Abirami Home Furniture — furniture manufacturer & retailer with showrooms at Onangudi and Aranthangi.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${COMPANY.name} — sofas, cots, dining sets & more`, template: `%s · ${COMPANY.name}` },
  description,
  applicationName: COMPANY.name,
  // The link preview shown when the site is shared on WhatsApp, Facebook, etc.
  openGraph: {
    type: "website",
    siteName: COMPANY.name,
    title: `${COMPANY.name} — sofas, cots, dining sets & more`,
    description,
    images: [{ url: "/brand/og.png", width: 1200, height: 630, alt: COMPANY.name }],
  },
  // Kept out of Google during the trial; set ALLOW_INDEXING=1 when the shop goes public.
  robots: process.env.ALLOW_INDEXING === "1" ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#7a2806" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
