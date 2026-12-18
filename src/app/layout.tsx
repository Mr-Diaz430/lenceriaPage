import type { Metadata } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
import { site } from "@/config/site";
import { getSettings } from "@/lib/settings";
import { buildSiteMetadata } from "@/lib/site-metadata";
import "./globals.css";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400"],
  variable: "--font-cormorant",
  display: "swap",
});

const sansFont = Jost({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--font-jost",
  display: "swap",
});

/**
 * The shop name is editable from the admin panel, so the root metadata reads
 * the settings store per request (S4) instead of the static `site.name`. The
 * title template and description keep the same meaning as before.
 */
export async function generateMetadata(): Promise<Metadata> {
  return buildSiteMetadata(await getSettings());
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={site.locale} className={`${displayFont.variable} ${sansFont.variable}`}>
      <body className="flex min-h-dvh flex-col bg-bone text-ink">{children}</body>
    </html>
  );
}
