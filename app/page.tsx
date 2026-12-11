import { AddressForm } from "@/components/AddressForm";
import { Icon, type IconName } from "@/components/Icon";
import { ReportPreview } from "@/components/ReportPreview";
import { CHECKS } from "@/lib/checks";
import { SITE } from "@/lib/site";

const FAQ = [
  { q: "Vad ingår i den gratis rapporten?", a: "Närservice, kollektivtrafik, skolor, kommunens befolkning och inkomst, brottsstatistik, prisutveckling och tillgängliga kartunderlag för mark och miljö. Rapporten kan laddas ner som JSON eller CSV." },
  { q: "Varifrån kommer uppgifterna?", a: "Från öppna källor som SCB, Skolverket, OpenStreetMap, Brå via Kolada, Polisen, SGU, SGI och MSB/MCF. Källor, statistikår och begränsningar visas i rapporten." },
  { q: "Vad är ett dolt fel?", a: "Ett fel som inte gick att upptäcka vid en normal undersökning av bostaden och som köparen inte borde ha räknat med med hänsyn till bostadens ålder och skick." },
  { q: "Vad ingår i granskningen för 495 kr?", a: "En granskning av föreningens ekonomi, stambyte, fukt, el, asbest, radon, tak, fasad och ventilation utifrån tillgängliga handlingar." },
  { q: "Ersätter rapporten en besiktning?", a: "Nej. Den hjälper dig att veta vad du ska fråga om och vad en besiktningsman bör titta extra på. Kommunstatistik och kartunderlag beskriver inte skicket i en viss bostad." },
];

const features: { icon: IconName; title: string; text: string; source: string }[] = [
  { icon: "chart", title: "Förstå prisbilden", text: "Sätt bostadsköpet i ett större sammanhang med officiell prisstatistik och utveckling över tid.", source: "SCB" },
  { icon: "train", title: "Få koll på vardagen", text: "Hitta kollektivtrafik, matbutiker, vård och grönområden. Se gångavstånd när vägnätet är tillgängligt.", source: "OpenStreetMap · SL i Stockholm" },
  { icon: "school", title: "Lär känna skolorna", text: "Se skolor i närheten och vilka som kunnat matchas mot det officiella skolenhetsregistret.", source: "Skolverket · OpenStreetMap" },
  { icon: "users", title: "Lär känna kommunen", text: "Befolkning, åldersfördelning och inkomst ger mer sammanhang än en bostadsannons.", source: "SCB" },
  { icon: "shield", title: "Se vad du bör undersöka", text: "Utforska berggrund och tillgängliga kartor över skred och översvämning, med tydliga begränsningar.", source: "SGU · SGI · MSB/MCF" },
  { icon: "pin", title: "Se fakta i sitt sammanhang", text: "Läs kommunens årsstatistik över anmälda brott separat från polisens publicerade händelser.", source: "Brå via Kolada · Polisen" },
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "Service", name: "Granskning av dolda fel", provider: { "@type": "Organization", name: SITE.name, url: SITE.url }, areaServed: "SE", offers: { "@type": "Offer", price: "495", priceCurrency: "SEK" } },
  { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) },
];

export default function Home() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <span className="eyebrow"><span className="status-dot" /> MER KOLL FÖRE BUDGIVNINGEN</span>
        <h1 id="hero-title">Hitta rätt hem.<br /><em>Se hela bilden.</em></h1>
        <p className="lead">Det finns mer att veta än det som syns på visningen. Lär känna området, förstå prisbilden och upptäck vad du bör undersöka före köpet.</p>
        <div id="analysera"><AddressForm /></div>
        <div className="hero-assurances"><span><Icon name="check" size={16} /> Gratis områdesrapport</span><span><Icon name="check" size={16} /> Inget konto behövs</span></div>
      </div>
      <ReportPreview />
    </section>

    <section className="source-strip" aria-label="Rapportens datakällor"><span>ETT BESLUT MED BÄTTRE UNDERLAG</span><div><strong>SCB</strong><strong>Skolverket</strong><strong>OpenStreetMap</strong><strong>SGU & SGI</strong><strong>Brå / Kolada</strong></div></section>

    <section id="funktioner" className="home-section" aria-labelledby="h-features">
      <div className="section-heading"><span className="eyebrow">ALLT PÅ ETT STÄLLE</span><h2 id="h-features">Se mer än bilderna<br />i bostadsannonsen.</h2><p>Från vägen till skolan till statistiken bakom området. Vi samlar öppna uppgifter och gör dem lättare att förstå.</p></div>
      <div className="feature-grid">{features.map((feature) => <article className="feature-card" key={feature.title}><span className="feature-icon"><Icon name={feature.icon} size={23} /></span><h3>{feature.title}</h3><p>{feature.text}</p><span className="feature-source">{feature.source}</span></article>)}</div>
    </section>

    <section id="sa-fungerar-det" className="home-section steps" aria-labelledby="h-steps">
      <div className="section-heading"><span className="eyebrow">FRÅN ADRESS TILL ÖVERBLICK</span><h2 id="h-steps">Bättre förberedd.<br />På tre enkla steg.</h2></div>
      <ol>
        <li><span className="step-number">01</span><h3>Hitta bostaden</h3><p>Skriv en adress med kommun eller klistra in länken till annonsen på Hemnet.</p></li>
        <li><span className="step-number">02</span><h3>Utforska området</h3><p>Läs fakta från öppna källor. Varje del laddas för sig och visar källans begränsningar.</p></li>
        <li><span className="step-number">03</span><h3>Ta nästa steg med koll</h3><p>Ladda ner dina uppgifter och ta med frågorna till mäklaren eller besiktningsmannen.</p></li>
      </ol>
    </section>

    <section id="priser" className="home-section" aria-labelledby="h-prices">
      <div className="section-heading"><span className="eyebrow">VÄLJ HUR DJUPT DU VILL GÅ</span><h2 id="h-prices">Börja med området.<br />Gå vidare med bostaden.</h2><p>Områdesrapporten är gratis. Behöver du hjälp med handlingarna kan du beställa en separat granskning.</p></div>
      <div className="pricing-grid">
        <article className="pricing-card"><span className="pill">ÖPPNA DATA</span><h3>Områdeskoll</h3><p className="pricing-amount">0 kr <span>/ rapport</span></p><p>En första överblick över platsen du funderar på att flytta till.</p><ul>{["Närservice, skolor och kollektivtrafik", "Kommunstatistik och prisutveckling", "Tillgängliga mark- och miljöunderlag", "Ladda ner JSON och CSV"].map((text) => <li key={text}><Icon name="check" size={17} />{text}</li>)}</ul><a className="button button-outline" href="#analysera">Skapa gratis rapport <Icon name="arrow" size={17} /></a></article>
        <article className="pricing-card pricing-featured"><span className="pill">FÖRDJUPAD GRANSKNING</span><h3>Koll på det dolda</h3><p className="pricing-amount">495 kr <span>/ rapport</span></p><p>Granskning av tillgängliga handlingar inför ditt bostadsköp.</p><ul>{["Föreningens ekonomi och underhåll", "Fukt, stammar, el och byggmaterial", "Tak, ventilation och radon", "Leverans via e-post inom 48 timmar"].map((text) => <li key={text}><Icon name="check" size={17} />{text}</li>)}</ul><a className="button button-lime" href="#analysera">Börja med din adress <Icon name="arrow" size={17} /></a></article>
      </div>
    </section>

    <section className="home-section checks" aria-labelledby="h-checks"><div className="section-heading"><span className="eyebrow">BAKOM YTAN</span><h2 id="h-checks">De viktiga frågorna<br />innan du skriver på.</h2><p>Det här tittar vi närmare på i den betalda granskningen, utifrån de handlingar som finns.</p></div><ul>{CHECKS.map((item) => <li key={item.id}><Icon name="check" size={18} /><div><strong>{item.name}</strong><span>{item.why}</span></div></li>)}</ul></section>

    <section id="fragor" className="home-section faq" aria-labelledby="h-faq"><div className="section-heading"><span className="eyebrow">BRA ATT VETA</span><h2 id="h-faq">Lite färre frågetecken.</h2></div><div>{FAQ.map((item) => <details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>)}</div></section>
    <section className="cta-band"><div><span className="eyebrow">DITT NÄSTA KAPITEL BÖRJAR HÄR</span><h2>En adress. Mer att gå på.</h2><p>Ta reda på mer om platsen du vill kalla hemma.</p></div><a className="button button-lime" href="#analysera">Utforska en bostad <Icon name="arrow" size={18} /></a></section>
  </>;
}
