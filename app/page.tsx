import { AddressForm } from "@/components/AddressForm";
import { CHECKS } from "@/components/PaidReport";
import { SITE } from "@/lib/site";

const FAQ = [
  { q: "Vad är ett dolt fel?", a: "Ett fel som inte gick att upptäcka vid en normal undersökning av bostaden och som köparen inte borde ha räknat med med hänsyn till bostadens ålder och skick." },
  { q: "Vad ingår i den gratis rapporten?", a: "Kollektivtrafik och vård i närheten, polisens senaste händelser i kommunen, radonbedömning och prisutveckling i området." },
  { q: "Vad ingår i rapporten för 495 kr?", a: "En granskning av föreningens ekonomi, stambyte, fukt, el, asbest, radon, tak, fasad och ventilation utifrån tillgängliga handlingar." },
  { q: "Ersätter rapporten en besiktning?", a: "Nej. Den hjälper dig att veta vad du ska fråga om och vad en besiktningsman bör titta extra på." },
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "Service", name: "Granskning av dolda fel", provider: { "@type": "Organization", name: SITE.name, url: SITE.url },
    areaServed: "SE", offers: { "@type": "Offer", price: "495", priceCurrency: "SEK" } },
  { "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
];

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="hero">
        <h1>Se det som visningen inte visar</h1>
        <p className="lead">Skriv adressen till bostaden du funderar på. Du får en gratis rapport om området direkt, och kan beställa en granskning av dolda fel för 495 kr.</p>
        <AddressForm />
      </section>

      <section id="sa-fungerar-det" className="steps" aria-labelledby="h-steps">
        <h2 id="h-steps">Så fungerar det</h2>
        <ol>
          <li><strong>Skriv adressen</strong> eller klistra in länken från Hemnet.</li>
          <li><strong>Läs områdesrapporten</strong> med trafik, vård, polisens händelser, radon och priser.</li>
          <li><strong>Beställ granskningen</strong> och få svar inom 48 timmar, före budgivningen.</li>
        </ol>
      </section>

      <section className="checks" aria-labelledby="h-checks">
        <h2 id="h-checks">Det vi granskar i den betalda rapporten</h2>
        <ul>{CHECKS.map((c) => <li key={c.id}><strong>{c.name}</strong><span>{c.why}</span></li>)}</ul>
      </section>

      <section id="fragor" className="faq" aria-labelledby="h-faq">
        <h2 id="h-faq">Vanliga frågor</h2>
        {FAQ.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
      </section>
    </>
  );
}
