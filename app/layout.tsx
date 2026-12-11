import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import { SITE } from "@/lib/site";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-display", display: "swap" });
const text = Source_Serif_4({ subsets: ["latin"], variable: "--f-text", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: "Dolda fel i bostaden – granska innan du köper | Dolda Fel", template: "%s | Dolda Fel" },
  description: SITE.description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "sv_SE", siteName: SITE.name, url: SITE.url, description: SITE.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#9A2E22", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv" className={`${display.variable} ${text.variable}`}>
      <body>
        <a href="#main" className="skip">Hoppa till innehållet</a>
        <header className="site">
          <Link href="/" className="logo">Dolda Fel</Link>
          <nav aria-label="Huvudmeny"><Link href="/#sa-fungerar-det">Så fungerar det</Link><Link href="/#fragor">Frågor</Link></nav>
        </header>
        <main id="main">{children}</main>
        <footer className="site">© {new Date().getFullYear()} {SITE.name}. Data från OpenStreetMap, Polisen och SGU.</footer>
      </body>
    </html>
  );
}
