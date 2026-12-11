import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { Icon } from "@/components/Icon";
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

export const viewport: Viewport = { themeColor: "#203f32", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv" className={`${display.variable} ${text.variable}`}>
      <body>
        <a href="#main" className="skip">Hoppa till innehållet</a>
        <header className="site">
          <Link href="/" className="logo"><span className="brand-mark"><Icon name="home" size={20} /></span>Dolda Fel<span className="brand-sub">BÄTTRE BOSTADSBESLUT</span></Link>
          <nav aria-label="Huvudmeny"><Link href="/#funktioner">Vad du får</Link><Link href="/#sa-fungerar-det">Så fungerar det</Link><Link href="/#priser">Priser</Link><Link href="/#fragor">Frågor</Link></nav>
          <Link href="/#analysera" className="button button-dark nav-cta">Analysera bostad <Icon name="arrow" size={16} /></Link>
        </header>
        <main id="main">{children}</main>
        <footer className="site"><div className="footer-top"><div><Link href="/" className="logo"><span className="brand-mark"><Icon name="home" /></span>Dolda Fel</Link><p>Mer kunskap om nästa hem.<br />Bättre förberedd inför nästa beslut.</p></div><nav aria-label="Sidfot"><Link href="/#analysera">Skapa en rapport</Link><Link href="/#funktioner">Våra datakällor</Link><Link href="/#fragor">Vanliga frågor</Link></nav></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {SITE.name}</span><span>Öppna data. Tydliga källor. Byggt för bostadsköpare i Sverige.</span></div></footer>
      </body>
    </html>
  );
}
