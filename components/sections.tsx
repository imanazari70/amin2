import { Card, CardError } from "./Card";
import { walkMin, type Geo, type Place } from "@/lib/geo";
import { getCrime, getDaily, getHealthcare, getPrices, getRadon, getSchools, getScores, getTransport } from "@/lib/data";

const fmt = new Intl.NumberFormat("sv-SE");
const dist = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

function PlaceList({ items, empty }: { items: Place[]; empty: string }) {
  if (!items.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="places">
      {items.map((p) => (
        <li key={p.kind + p.name}>
          <span><strong>{p.name}</strong> <span className="muted">{p.kind}</span></span>
          <span className="dist">{dist(p.distance)} · {walkMin(p.distance)} min till fots</span>
        </li>
      ))}
    </ul>
  );
}

export async function TransportSection({ geo }: { geo: Geo }) {
  try {
    const items = await getTransport(geo);
    return <Card title="Kollektivtrafik" note="inom 800 m"><PlaceList items={items} empty="Inga hållplatser hittades inom 800 m." /></Card>;
  } catch { return <CardError title="Kollektivtrafik" />; }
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
    return <Card title="Skolor och förskolor" note="skola 1,5 km · förskola 1 km"><PlaceList items={items} empty="Inga skolor eller förskolor hittades i närheten." /><p className="source">Källa: OpenStreetMap. Betyg och meritvärden finns hos Skolverket (SIRIS).</p></Card>;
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
  const r = await getRadon(geo, floor);
  return (
    <Card title="Radon" note="indikativ" tone={r.level === "Låg" ? "ok" : "warn"}>
      <p className="big">{r.level}</p>
      <p>{r.text}</p>
      {r.basis && <p className="source">Underlag: {r.basis}.</p>}
      <p className="source">Gränsvärde: 200 Bq/m³ (Strålsäkerhetsmyndigheten). Bara mätning i bostaden ger ett säkert svar.</p>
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
