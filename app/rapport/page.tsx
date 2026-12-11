import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CardSkeleton } from "@/components/Card";
import { AddressForm } from "@/components/AddressForm";
import { PaidReport } from "@/components/PaidReport";
import { CrimeSection, CrimeStatisticsSection, DailySection, DemographicsSection, EnvironmentSection, HealthSection, MapCard, PriceSection, RadonSection, SchoolRegistrySection, SchoolSection, ScoreStrip, TransportSection } from "@/components/sections";
import { geocode } from "@/lib/geo";
import { parseAddress, type ParsedAddress } from "@/lib/parseAddress";
import { SLSection } from "@/components/sections";
import { Icon } from "@/components/Icon";

type Props = { searchParams: Promise<{ q?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = await searchParams;
  if (!q) return {};
  const p = parseAddress(q);
  const short = [p.street, p.number].filter(Boolean).join(" ");
  return {
    title: `${short} – områdesrapport och dolda fel`,
    description: `Gratis rapport för ${p.label}: kollektivtrafik, vård, skolor, radon, prisutveckling och polisens händelser.`,
    alternates: { canonical: `/rapport?q=${encodeURIComponent(p.label)}` },
  };
}

export default async function ReportPage({ searchParams }: Props) {
  const { q } = await searchParams;
  if (!q?.trim()) redirect("/");
  const parsed = parseAddress(q);

  return (
    <div className="report">
      <nav aria-label="Brödsmulor" className="crumbs"><a href="/">Start</a> / Rapport</nav>
      <div className="report-heading"><div><span className="eyebrow"><span className="status-dot" /> DIN OMRÅDESRAPPORT</span>
      <h1>{[parsed.street, parsed.number].filter(Boolean).join(" ") || parsed.label}</h1>
      <p className="lead">
        {[parsed.floor && `${parsed.floor} tr`, parsed.area, parsed.municipality].filter(Boolean).join(", ")}
        {parsed.source === "hemnet" && " (från Hemnet-länk)"}
      </p>

      </div><div className="report-downloads" aria-label="Ladda ner rapporten">
        <a href={`/api/report?q=${encodeURIComponent(parsed.raw)}`} download><Icon name="download" size={15} /> Rapport · JSON</a>
        <a href={`/api/report?q=${encodeURIComponent(parsed.raw)}&format=csv`} download><Icon name="download" size={15} /> Fakta · CSV</a>
      </div>
      </div>
      <p className="report-intro-note">Gratis rapport med öppna data. Källor och statistikår visas per kort. Uppgifter kan vara cachelagrade; saknade uppgifter markeras.</p>

      <Suspense fallback={<GridSkeleton />}>
        <Report parsed={parsed} />
      </Suspense>

      <PaidReport address={parsed.label} />
    </div>
  );
}

async function Report({ parsed }: { parsed: ParsedAddress }) {
  const geo = await geocode(parsed);
  if (!geo)
    return (
      <div className="notfound">
        <p>Adressen hittades inte. Kontrollera gatunamn och nummer, och lägg till kommunen.</p>
        <AddressForm initial={parsed.raw} />
      </div>
    );

  return (
    <>
      <p className="geo muted">
        {geo.displayName} · <a href={`https://www.openstreetmap.org/?mlat=${geo.lat}&mlon=${geo.lon}#map=16/${geo.lat}/${geo.lon}`} rel="noopener" target="_blank">Visa på karta</a>
        {geo.precision === "approximate" && " · Ungefärlig position: husnumret kunde inte verifieras. Avstånd och kartträffar utgår från denna position."}
      </p>
      <Suspense fallback={null}><ScoreStrip geo={geo} /></Suspense>
      <nav className="report-nav" aria-label="Rapportens delar"><a href="#c-karta">Översikt & karta</a><a href="#c-kollektivtrafik">Vardagsliv</a><a href="#c-skolor-och-forskolor">Skolor</a><a href="#c-prisutveckling">Prisbild</a><a href="#c-befolkning-och-inkomst">Kommunfakta</a><a href="#c-mark-skred-och-oversvamning">Mark & miljö</a><a href="#bestall">Fördjupad granskning</a></nav>
      <div className="grid">
        <MapCard geo={geo} />
        <Suspense fallback={null}><SLSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Kollektivtrafik" />}><TransportSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Vård och apotek" />}><HealthSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Skolor och förskolor" />}><SchoolSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Vardagen runt hörnet" />}><DailySection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Radon" />}><RadonSection geo={geo} floor={parsed.floor} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Prisutveckling" />}><PriceSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Befolkning och inkomst" />}><DemographicsSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Anmälda brott – årsstatistik" />}><CrimeStatisticsSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Skolverkets skolenhetsregister" />}><SchoolRegistrySection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Mark, skred och översvämning" wide />}><EnvironmentSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Polisens händelser" wide />}><CrimeSection geo={geo} /></Suspense>
      </div>
    </>
  );
}

function GridSkeleton() {
  return (
    <div className="grid">
      <CardSkeleton title="Polisens händelser" wide />
      {["Kollektivtrafik", "Vård och apotek", "Skolor och förskolor", "Radon", "Prisutveckling"].map((t) => <CardSkeleton key={t} title={t} />)}
    </div>
  );
}
