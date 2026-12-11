import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CardSkeleton } from "@/components/Card";
import { AddressForm } from "@/components/AddressForm";
import { PaidReport } from "@/components/PaidReport";
import { CrimeSection, DailySection, HealthSection, MapCard, PriceSection, RadonSection, SchoolSection, ScoreStrip, TransportSection } from "@/components/sections";
import { geocode } from "@/lib/geo";
import { parseAddress, type ParsedAddress } from "@/lib/parseAddress";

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
      <h1>{[parsed.street, parsed.number].filter(Boolean).join(" ") || parsed.label}</h1>
      <p className="lead">
        {[parsed.floor && `${parsed.floor} tr`, parsed.area, parsed.municipality].filter(Boolean).join(", ")}
        {parsed.source === "hemnet" && " (från Hemnet-länk)"}
      </p>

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
      </p>
      <Suspense fallback={null}><ScoreStrip geo={geo} /></Suspense>
      <div className="grid">
        <MapCard geo={geo} />
        <Suspense fallback={<CardSkeleton title="Kollektivtrafik" />}><TransportSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Vård och apotek" />}><HealthSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Skolor och förskolor" />}><SchoolSection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Vardagen runt hörnet" />}><DailySection geo={geo} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Radon" />}><RadonSection geo={geo} floor={parsed.floor} /></Suspense>
        <Suspense fallback={<CardSkeleton title="Prisutveckling" />}><PriceSection geo={geo} /></Suspense>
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
