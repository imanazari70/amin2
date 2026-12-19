import { Card, CardError } from "./Card";
import { type Geo, type Place } from "@/lib/geo";
import { getCrime, getDaily, getHealthcare, getPrices, getRadon, getSchools, getScores, getTransport } from "@/lib/data";
import { getDemographics } from "@/lib/scb";
import { getCrimeStatistics } from "@/lib/crime-stats";
import { getSchoolRegistry } from "@/lib/schools";
import { getFlood, getGeology, getLandslide } from "@/lib/environment";
import { getSLDepartures } from "@/lib/sl";
import { bedrockLevel, getRadonMeasurements, overallLevel, RADON_LEVEL_META, scalePosition, waterLevel } from "@/lib/radon";

const fmt = new Intl.NumberFormat("sv-SE");
const dist = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

function PlaceList({ items, empty }: { items: Place[]; empty: string }) {
  if (!items.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="places">
      {items.map((p) => (
        <li key={p.kind + p.name}>
          <span><strong>{p.name}</strong> <span className="muted">{p.kind}</span>{p.schoolUnitCode && <small className="source">Skolverket: {p.schoolUnitCode}{p.grades?.length ? ` · årskurs ${p.grades.join(", ")}` : ""}</small>}</span>
          <span className="dist">{dist(p.distance)}{p.distanceType === "walking" ? ` gångväg · ${p.walkingMinutes} min` : " fågelväg"}</span>
        </li>
      ))}
    </ul>
  );
}

export async function TransportSection({ geo }: { geo: Geo }) {
  try {
    const items = await getTransport(geo);
    return <Card title="Kollektivtrafik" note="sökning inom 800 m fågelväg"><PlaceList items={items} empty="Inga hållplatser hittades inom 800 m." /><p className="source">Källa: {items[0]?.source ?? "OpenStreetMap"}. Gångväg beräknas i vägnätet när routning är tillgänglig. Tidtabeller och avgångar ingår inte.</p></Card>;
  } catch { return <CardError title="Kollektivtrafik" />; }
}

export async function SLSection({ geo }: { geo: Geo }) {
  try {
    const result = await getSLDepartures(geo);
    if (!result) return null;
    return <Card title="SL: kommande avgångar" note="Stockholms län · utan API-nyckel">
      <p>{result.sites[0] ? `Närmaste hållplatsgrupp: ${result.sites[0].name} · ${dist(result.sites[0].distance)} fågelväg.` : "Ingen SL-hållplats hittades inom 1,5 km."}</p>
      {!result.departuresAvailable && result.sites.length > 0 && <p className="muted">Avgångar kunde inte hämtas just nu.</p>}
      {result.departuresAvailable && !result.departures.length && <p className="muted">Inga avgångar rapporterade de närmaste 30 minuterna.</p>}
      <ul className="events">{result.departures.map((departure, index) => <li key={index}><strong>{departure.line.designation}</strong> {departure.destination} · {departure.state === "CANCELLED" ? "Inställd" : departure.display}{departure.deviations?.map((deviation) => deviation.message).join(" · ") && <span className="muted"> · {departure.deviations?.map((deviation) => deviation.message).join(" · ")}</span>}</li>)}</ul>
      <p className="source">Källa: <a href={result.source}>SL Transport</a>. Kontrollerat {new Date(result.checkedAt).toLocaleTimeString("sv-SE", { timeZone: "Europe/Stockholm" })} svensk tid. Upp till 30 sekunders cache. Visar närmaste hållplatsgrupp.</p>
    </Card>;
  } catch { return /stockholm/i.test(geo.county ?? geo.city ?? "") ? <CardError title="SL: kommande avgångar" /> : null; }
}

export async function HealthSection({ geo }: { geo: Geo }) {
  try {
    const items = await getHealthcare(geo);
    return <Card title="Vård och apotek" note="inom 2 km"><PlaceList items={items} empty="Ingen vård hittades inom 2 km." /></Card>;
  } catch { return <CardError title="Vård och apotek" />; }
}

export async function CrimeSection({ geo }: { geo: Geo }) {
  try {
    const c = await getCrime(geo);
    return (
      <Card title="Polisens händelser" note={`senaste i ${geo.city ?? "kommunen"}`} wide>
        <p className="big">{c.total} <span>rapporterade händelser</span></p>
        <ul className="bars">
          {c.byType.map(([type, n]) => (
            <li key={type}>
              <span>{type}</span>
              <span className="bar" style={{ ["--w" as string]: `${(n / (c.byType[0]?.[1] || 1)) * 100}%` }} />
              <span className="dist">{n}</span>
            </li>
          ))}
        </ul>
        <ul className="events">
          {c.latest.map((e, i) => (
            <li key={i}><time dateTime={e.date}>{e.date}</time> {e.type}{e.near && <em className="tag">nära</em>} <span className="muted">{e.summary}</span></li>
          ))}
        </ul>
        <p className="source">Källa: polisen.se. Visar händelser som polisen publicerat, inte all brottslighet.</p>
      </Card>
    );
  } catch { return <CardError title="Polisens händelser" />; }
}

export async function SchoolSection({ geo }: { geo: Geo }) {
  try {
    const items = await getSchools(geo);
    return <Card title="Skolor och förskolor" note="sökradie: skola 1,5 km · förskola 1 km"><PlaceList items={items} empty="Inga skolor eller förskolor hittades i närheten." /><p className="source">Platser: OpenStreetMap. Matchade skolor kompletteras med Skolverkets officiella register. Förskolor och omatchade skolor är inte verifierade mot registret.</p></Card>;
  } catch { return <CardError title="Skolor och förskolor" />; }
}

export async function DailySection({ geo }: { geo: Geo }) {
  try {
    const items = await getDaily(geo);
    return <Card title="Vardagen runt hörnet" note="mat, park, gym"><PlaceList items={items} empty="Inget hittades inom gångavstånd." /></Card>;
  } catch { return <CardError title="Vardagen runt hörnet" />; }
}

export async function ScoreStrip({ geo }: { geo: Geo }) {
  try {
    const sc = await getScores(geo);
    return (
      <ul className="score" aria-label="Områdesöversikt">
        {sc.map((s) => (
          <li key={s.label}>
            <span className="score__dots" role="img" aria-label={`${s.score} av 5`}>{"●".repeat(s.score)}<i>{"●".repeat(5 - s.score)}</i></span>
            <strong>{s.label}</strong>
          </li>
        ))}
      </ul>
    );
  } catch { return null; }
}

export function MapCard({ geo }: { geo: Geo }) {
  const dx = 0.005, dy = 0.003;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${geo.lon - dx}%2C${geo.lat - dy}%2C${geo.lon + dx}%2C${geo.lat + dy}&layer=mapnik&marker=${geo.lat}%2C${geo.lon}`;
  return (
    <Card title="Karta" wide>
      <iframe className="mapframe" title={`Karta över ${geo.displayName}`} src={src} loading="lazy" />
      <p className="source">Kartdata © OpenStreetMap-bidragsgivare.</p>
    </Card>
  );
}

export async function RadonSection({ geo, floor }: { geo: Geo; floor?: number }) {
  const [r, water] = await Promise.all([getRadon(geo, floor), getRadonMeasurements(geo).catch(() => null)]);
  const overall = overallLevel([bedrockLevel(r.level), waterLevel(water?.stats.max ?? null)]);
  const meta = RADON_LEVEL_META[overall];
  const tone = overall === "green" ? "ok" : overall === "red" ? "danger" : overall === "yellow" ? "warn" : "neutral";
  return (
    <Card title="Radon" note="indikativ" tone={tone}>
      <div className={`radon-status radon--${overall}`} role="status" aria-label={`Radonnivå: ${meta.label}. ${meta.note}`}>
        <span className="radon-dot" aria-hidden="true" />
        <span>
          <span className="radon-label">{meta.label}</span>
          <span className="radon-note">{meta.note}</span>
        </span>
      </div>
      <p>{r.text}</p>
      {r.basis && <p className="source">Berggrund (indikativt): {r.basis}.</p>}
      {water && water.stats.count > 0 ? (
        <>
          <div className="radon-track" role="img" aria-label={`Skala 0 till över 2 000 Bq per liter. Median ${water.stats.median} Bq per liter, högsta ${water.stats.max} Bq per liter.`}>
            <span className="radon-zone--green" />
            <span className="radon-zone--yellow" />
            <span className="radon-zone--red" />
            <span className="radon-tick" style={{ left: "45%" }} />
            <span className="radon-tick" style={{ left: "80%" }} />
            <span className="radon-marker radon-marker--median" style={{ left: `${scalePosition(water.stats.median!)}%` }} />
            <span className="radon-marker radon-marker--max" style={{ left: `${scalePosition(water.stats.max!)}%` }} />
          </div>
          <div className="radon-scale-ticks" aria-hidden="true"><span>0</span><span>100</span><span>1 000</span><span>2 000+ Bq/l</span></div>
          <p className="source">SGU, radon i brunnsvatten: {water.stats.count} mätningar i {water.region.name} – ● median {fmt.format(water.stats.median!)} Bq/l, ◆ högsta {fmt.format(water.stats.max!)} Bq/l{water.stats.latest?.datum ? `, senaste prov ${water.stats.latest.datum}` : ""}. Skalan är bruten: intervallet 100–1 000 Bq/l är komprimerat.</p>
          {water.nearest && <p className="source">Närmaste registrerade mätplats: {water.nearest.platsnamn ?? "udpilserad punkt"} – {fmt.format(water.nearest.varde)} Bq/l{water.nearest.datum ? ` (${water.nearest.datum})` : ""}, {dist(water.nearest.distance)} fågelväg.</p>}
        </>
      ) : (
        <p className="source">{water ? `Inga registrerade SGU-mätningar av radon i brunnsvatten i ${water.region.name}. Avsaknad av mätningar betyder inte att radon saknas.` : "Kommunen kunde inte fastställas – SGU:s brunnsvattenmätningar kunde inte hämtas."}</p>
      )}
      <p className="source">Nivågränser (vatten): 100 Bq/l – EU-direktiv 2013/51/Euratom och LIVSFS 2022:12; 1 000 Bq/l – Livsmedelsverkets riktvärde för enskild brunn. Mätning i brunnsvatten ersätter inte mätning av radon i bostadsluft, där gäller 200 Bq/m³ (SSM). Bara mätning i bostaden ger ett säkert svar.</p>
    </Card>
  );
}


const pct = (v: number | null) => v == null ? "–" : `${v > 0 ? "+" : ""}${String(v).replace(".", ",")} %`;
const cls = (v: number | null) => v == null ? "" : v >= 0 ? "pos" : "neg";

export async function PriceSection({ geo }: { geo: Geo }) {
  const { rows } = await getPrices(geo);
  const q = encodeURIComponent([geo.suburb, geo.city].filter(Boolean).join(" "));
  if (!rows.length)
    return (
      <Card title="Prisutveckling" tone="warn">
        <p className="muted">Prisstatistiken kunde inte hämtas just nu. Se slutpriser i området:</p>
        <p><a href={`https://www.booli.se/sok/slutpriser?q=${q}`} target="_blank" rel="noopener">Slutpriser på Booli</a></p>
      </Card>
    );
  return (
    <Card title="Prisutveckling" note="SCB, officiell statistik">
      {rows.map((r) => (
        <div className="pricerow" key={r.label}>
          <h3>{r.label}</h3>
          <p className="big">{fmt.format(r.avgTkr)} <span>tkr i medelpris {r.year}</span></p>
          <dl className="stats">
            <div><dt>Senaste året</dt><dd className={cls(r.ch1)}>{pct(r.ch1)}</dd></div>
            <div><dt>Senaste 5 åren</dt><dd className={cls(r.ch5)}>{pct(r.ch5)}</dd></div>
          </dl>
        </div>
      ))}
      <p className="source">Medelpris på sålda objekt (inte kr/m²), på kommun- respektive länsnivå. Priser per kvm i ditt kvarter: <a href={`https://www.booli.se/sok/slutpriser?q=${q}`} target="_blank" rel="noopener">Booli</a>.</p>
    </Card>
  );
}

export async function DemographicsSection({ geo }: { geo: Geo }) {
  try {
    const data = await getDemographics(geo);
    return <Card title="Befolkning och inkomst" note={data.region.name}>
      <p className="big">{data.residents === null ? "Uppgift saknas" : fmt.format(data.residents)} <span>invånare {data.populationYear}</span></p>
      <dl className="facts">
        {data.ages.map((age) => <div key={age.label}><dt>{age.label}</dt><dd>{fmt.format(age.count)} invånare</dd></div>)}
        <div><dt>Median årsinkomst {data.incomeYear}</dt><dd>{data.medianIncome === null ? "Uppgift saknas" : `${fmt.format(data.medianIncome)} tkr`}</dd></div>
        <div><dt>Medel årsinkomst {data.incomeYear}</dt><dd>{data.meanIncome === null ? "Uppgift saknas" : `${fmt.format(data.meanIncome)} tkr`}</dd></div>
      </dl>
      <p className="source">Källa: <a href={data.populationSource} target="_blank" rel="noopener">SCB befolkning</a> och <a href={data.incomeSource} target="_blank" rel="noopener">inkomster</a>. Kommunnivå. Årsinkomst före skatt, 20+ år, boende i Sverige hela året. Åldersgrupper summeras från SCB:s åldersklasser; skyddade uppgifter kan ge avrundningsskillnader.</p>
    </Card>;
  } catch { return <CardError title="Befolkning och inkomst" />; }
}

export async function CrimeStatisticsSection({ geo }: { geo: Geo }) {
  try {
    const data = await getCrimeStatistics(geo);
    return <Card title="Anmälda brott – årsstatistik" note={data.region.name}>
      <dl className="facts">{data.rows.map((row) => <div key={row.code}><dt>{row.label} {row.latest?.year}</dt><dd>{row.latest ? fmt.format(Math.round(row.latest.value)) : "Uppgift saknas"}</dd></div>)}</dl>
      <p className="source">Antal per 100 000 invånare. Källa: <a href="https://www.kolada.se" target="_blank" rel="noopener">Brå och SCB via Kolada</a>. Kommunnivå, inte risk för en viss bostad. Anmälda brott omfattar inte all faktisk brottslighet.</p>
    </Card>;
  } catch { return <CardError title="Anmälda brott – årsstatistik" />; }
}

export async function SchoolRegistrySection({ geo }: { geo: Geo }) {
  try {
    const data = await getSchoolRegistry(geo);
    return <Card title="Skolverkets skolenhetsregister" note={data.region.name}>
      <p className="big">{data.schools.length} <span>aktiva skolenheter i kommunen</span></p>
      <p>Skolorna i närhetslistan matchas mot det officiella registret. Registret omfattar olika skolformer, inte bara grundskolor.</p>
      <details><summary>Visa skolor i kommunen</summary><ul>{data.schools.slice().sort((first, second) => first.name.localeCompare(second.name, "sv")).map((school) => <li key={school.schoolUnitCode}><a href={`https://api.skolverket.se/skolenhetsregistret/v2/school-units/${school.schoolUnitCode}`} target="_blank" rel="noopener">{school.name}</a></li>)}</ul></details>
      <p className="source">Källa: <a href={data.source} target="_blank" rel="noopener">Skolverkets API v2</a>. Skolenhetsantal är inte ett kvalitetsbetyg.</p>
    </Card>;
  } catch { return <CardError title="Skolverkets skolenhetsregister" />; }
}

export async function EnvironmentSection({ geo }: { geo: Geo }) {
  const [geology, flood, landslide] = await Promise.allSettled([getGeology(geo), getFlood(geo), getLandslide(geo)]);
  return <Card title="Mark, skred och översvämning" note="officiella kartunderlag" wide>
    <dl className="facts">
      <div><dt>Berggrund vid adressen (SGU)</dt><dd>{geology.status === "fulfilled" ? geology.value.bedrock ?? "Ingen täckande geologisk yta hittades" : "Källan kunde inte hämtas"}</dd></div>
      <div><dt>Översvämning (MSB/MCF)</dt><dd>{flood.status === "fulfilled" ? flood.value.status === "hit" ? `Träff i ${flood.value.hits.length} scenariolager: ${flood.value.hits.map((hit) => hit.layer).join(", ")}` : flood.value.checkedLayers ? `Ingen träff i ${flood.value.checkedLayers} kontrollerade scenariolager. Risknivån är inte fastställd.` : "Adressen ligger utanför de kontrollerade karteringsområdena. Risknivån är okänd." : "Källan kunde inte hämtas"}</dd></div>
      <div><dt>Skred (SGI)</dt><dd>{landslide.status === "fulfilled" ? landslide.value.status === "hit" ? "Adressen har träff i SGI:s skredriskkartering. Klass och underlag finns i rapportens nedladdning och hos SGI." : "Ingen träff i de kontrollerade regionala lagren. Skredrisken är okänd." : "Källan kunde inte hämtas"}</dd></div>
    </dl>
    <p className="source">SGI-kontrollen omfattar Göta älv, Säveån, Norsälven och Ångermanälven. Kartorna har begränsad täckning och olika scenarier. Ingen träff eller saknad data innebär inte att marken är säker. Radonhalter i bostaden kräver mätning; en berggrundskarta är ingen officiell radonriskkarta.</p>
    <p className="source"><a href="https://gis.sgi.se/skredriskkarteringar/" target="_blank" rel="noopener">SGI:s skredkartor</a> · <a href="https://gisapp.msb.se/Apps/oversvamningsportal/" target="_blank" rel="noopener">Översvämningsportalen</a></p>
  </Card>;
}
