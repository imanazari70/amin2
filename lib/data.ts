import { cache } from "react";
import { type Geo, type Place, overpass, toPlaces, distanceM } from "./geo";

const DAY = 60 * 60 * 24;
type Tags = Record<string, string>;

/** EN enda Overpass-förfrågan delas av alla kort (React cache) – färre anrop, färre 429. */
export const getNearby = cache(async (g: Geo) => {
  const a = `(around:2000,${g.lat},${g.lon})`;
  return overpass(`(
    node["station"="subway"]${a};node["railway"~"^(station|halt|tram_stop)$"]${a};node["highway"="bus_stop"]${a};
    nwr["amenity"~"^(hospital|clinic|doctors|pharmacy|dentist|school|kindergarten)$"]${a};nwr["healthcare"="centre"]${a};
    nwr["shop"~"^(supermarket|convenience|greengrocer)$"]${a};nwr["leisure"~"^(park|fitness_centre)$"]${a};
  );`);
});

type Group = "transport" | "health" | "school" | "daily";
const classify = (t: Tags): { group: Group; kind: string; max: number } | null => {
  if (t.station === "subway" || t.subway === "yes") return { group: "transport", kind: "Tunnelbana", max: 800 };
  if (t.railway === "tram_stop") return { group: "transport", kind: "Spårvagn", max: 800 };
  if (t.railway === "station" || t.railway === "halt") return { group: "transport", kind: "Pendeltåg/tåg", max: 800 };
  if (t.highway === "bus_stop") return { group: "transport", kind: "Buss", max: 800 };
  const h: Record<string, string> = { hospital: "Sjukhus", clinic: "Vårdcentral/klinik", doctors: "Läkare", pharmacy: "Apotek", dentist: "Tandläkare" };
  if (h[t.amenity]) return { group: "health", kind: h[t.amenity], max: 2000 };
  if (t.healthcare === "centre") return { group: "health", kind: "Vårdcentral", max: 2000 };
  if (t.amenity === "school") return { group: "school", kind: "Skola", max: 1500 };
  if (t.amenity === "kindergarten") return { group: "school", kind: "Förskola", max: 1000 };
  if (/^(supermarket|convenience|greengrocer)$/.test(t.shop)) return { group: "daily", kind: "Livsmedel", max: 1000 };
  if (t.leisure === "park") return { group: "daily", kind: "Park", max: 1000 };
  if (t.leisure === "fitness_centre") return { group: "daily", kind: "Gym", max: 1500 };
  return null;
};

async function places(g: Geo, group: Group, limit = 8): Promise<Place[]> {
  const els = await getNearby(g);
  const all = toPlaces(g, els, (t) => (classify(t)?.group === group ? classify(t)!.kind : ""), 500).filter((p) => p.kind);
  const maxOf = (k: string) => (k === "Förskola" || k === "Livsmedel" || k === "Park" ? 1000 : k === "Skola" || k === "Gym" ? 1500 : group === "transport" ? 800 : 2000);
  return all.filter((p) => p.distance <= maxOf(p.kind)).slice(0, limit);
}
export const getTransport = (g: Geo) => places(g, "transport");
export const getHealthcare = (g: Geo) => places(g, "health");
export const getSchools = (g: Geo) => places(g, "school");
export const getDaily = (g: Geo) => places(g, "daily");

/** Poäng 1–5 per kategori utifrån antal träffar – för sammanfattningsraden överst. */
export async function getScores(g: Geo) {
  const [t, h, s, d] = await Promise.all([getTransport(g), getHealthcare(g), getSchools(g), getDaily(g)]);
  const sc = (n: number, th: number[]) => 1 + th.filter((x) => n >= x).length;
  const bus = t.filter((p) => p.kind === "Buss").length;
  const fast = t.filter((p) => p.kind !== "Buss").length;
  return [
    { label: "Kommunikationer", score: Math.min(5, sc(bus + fast * 3, [1, 3, 6, 10])) },
    { label: "Vård", score: sc(h.length, [1, 3, 5, 8]) },
    { label: "Skolor", score: sc(s.length, [1, 3, 5, 8]) },
    { label: "Vardagsservice", score: sc(d.length, [1, 3, 5, 8]) },
  ];
}

export type CrimeSummary = { total: number; byType: [string, number][]; latest: { date: string; type: string; summary: string; near: boolean }[] };

/** Polisens öppna händelse-API (senaste händelser i kommunen) */
export async function getCrime(g: Geo): Promise<CrimeSummary> {
  const city = g.city?.replace(/s? kommun$/i, "") ?? "Stockholm";
  const r = await fetch(`https://polisen.se/api/events?locationname=${encodeURIComponent(city)}`, {
    headers: { "User-Agent": "DoldaFel/1.0" }, next: { revalidate: 60 * 60 },
  });
  if (!r.ok) throw new Error(`Polisen ${r.status}`);
  type Ev = { datetime: string; type: string; summary: string; location: { gps: string } };
  const events: Ev[] = await r.json();
  const ignore = /sammanfattning|övrigt|trafikkontroll|räddningsinsats/i;
  const relevant = events.filter((e) => !ignore.test(e.type));
  const counts = new Map<string, number>();
  for (const e of relevant) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  return {
    total: relevant.length,
    byType: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5),
    latest: relevant.slice(0, 4).map((e) => {
      const [lat, lon] = e.location.gps.split(",").map(Number);
      return { date: e.datetime.slice(0, 10), type: e.type, summary: e.summary, near: distanceM(g, { lat, lon }) < 1500 };
    }),
  };
}


export type RadonInfo = { level: "Låg" | "Måttlig" | "Förhöjd" | "Osäker"; text: string; basis?: string };

const SGU = "https://api.sgu.se/oppnadata/berggrund50k-250k/ogc/features/v1";

/** Berggrunden vid punkten (SGU öppna data, CC0). Hittar lagret själv; sätt SGU_BEDROCK_COLLECTION för att peka ut det. */
async function bedrockAt(g: Geo): Promise<string | null> {
  const cols = await (await fetch(`${SGU}/collections?f=json`, { next: { revalidate: 7 * DAY } })).json();
  const id: string | undefined = process.env.SGU_BEDROCK_COLLECTION ??
    cols.collections?.map((c: { id: string }) => c.id).find((i: string) => /berggrund|bergart/.test(i) && !/etikett|linje|struktur|punkt|forkast/.test(i));
  if (!id) return null;
  const e = 0.0004;
  const r = await fetch(`${SGU}/collections/${id}/items?f=json&limit=5&bbox=${g.lon - e},${g.lat - e},${g.lon + e},${g.lat + e}`, { next: { revalidate: 30 * DAY } });
  if (!r.ok) return null;
  const feats: { properties?: object }[] = (await r.json()).features ?? [];
  return feats.length ? feats.map((f) => JSON.stringify(f.properties ?? {})).join(" ").toLowerCase() : null;
}

/** Indikativ bedömning av markradonpotential. Ersätter inte mätning i bostaden. */
export async function getRadon(g: Geo, floor?: number): Promise<RadonInfo> {
  const upper = !!floor && floor >= 2;
  let rock: string | null = null;
  try { rock = await bedrockAt(g); } catch { /* faller tillbaka på generell text */ }
  const floorNote = upper ? ` Du bor på våning ${floor}, så markradon påverkar mindre – men byggnadsmaterial (blåbetong, byggt 1929–1975) kan ge radon på alla våningar.` : "";
  if (rock && /alunskiffer|alun/.test(rock))
    return { level: "Förhöjd", basis: "Alunskiffer i berggrunden vid adressen (SGU)", text: "Alunskiffer är uranrik och ger ofta höga markradonhalter. Be om radonmätning." + floorNote };
  if (rock && /granit|pegmatit|syenit/.test(rock))
    return { level: "Måttlig", basis: "Granitisk berggrund vid adressen (SGU)", text: "Uranhalten i granit varierar. Radonrisken beror mycket på jordlagret ovanpå." + floorNote };
  if (rock)
    return { level: "Låg", basis: "Berggrund utan känd förhöjd uranhalt (SGU)", text: "Berggrunden pekar inte mot förhöjd markradon, men jordlager (grus, sand, morän) kan ändå ge radon." + floorNote };
  return { level: "Osäker", text: "Vi kunde inte slå upp berggrunden för adressen. Radon går bara att fastställa genom mätning (minst 2 månader, oktober–april)." + floorNote };
}

export type PriceRow = { label: string; year: string; avgTkr: number; ch1: number | null; ch5: number | null };

const SCB = "https://api.scb.se/OV0104/v1/doris/sv/ssd/BO/BO0501";
const norm = (s: string) => s.toLowerCase().replace(/^\d+\s*/, "").replace(/\s+(kommun|län)$/, "").replace(/s$/, "").trim();

type PxVar = { code: string; text: string; values: string[]; valueTexts: string[] };

/** Hämtar medelpris (tkr) per år för en region ur en SCB-tabell. Väljer övriga variabler själv och loggar inget – kör `npm run probe` för att se valen. */
async function scbSeries(table: string, level: "kommun" | "lan", name?: string) {
  if (!name) return null;
  const url = `${SCB}/${table}`;
  const meta: { variables: PxVar[] } = await (await fetch(url, { next: { revalidate: 7 * DAY } })).json();
  const region = meta.variables.find((v) => /region/i.test(v.code));
  if (!region) return null;
  const idx = region.values.findIndex((c, i) => c.length === (level === "kommun" ? 4 : 2) && norm(region.valueTexts[i]) === norm(name));
  if (idx < 0) return null;
  const q = meta.variables.map((v) => {
    if (v === region) return { code: v.code, selection: { filter: "item", values: [v.values[idx]] } };
    if (/^tid$/i.test(v.code)) return { code: v.code, selection: { filter: "top", values: ["6"] } };
    const prefer = /contents/i.test(v.code) ? /medelpris|medel|genomsnitt/i : /totalt|samtliga|summa|permanent/i;
    const i = Math.max(0, v.valueTexts.findIndex((t) => prefer.test(t)));
    return { code: v.code, selection: { filter: "item", values: [v.values[i]] } };
  });
  const r = await fetch(url, { method: "POST", body: JSON.stringify({ query: q, response: { format: "json" } }), next: { revalidate: DAY } });
  if (!r.ok) return null;
  const j: { columns: { type: string }[]; data: { key: string[]; values: string[] }[] } = await r.json();
  const ti = j.columns.findIndex((c) => c.type === "t");
  const s = j.data.map((d) => ({ year: d.key[ti], v: Number(d.values[0]) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => a.year.localeCompare(b.year));
  if (!s.length) return null;
  const last = s[s.length - 1];
  const pct = (old?: number) => (old ? +(((last.v - old) / old) * 100).toFixed(1) : null);
  return { year: last.year, avg: last.v, ch1: pct(s[s.length - 2]?.v), ch5: pct(s[0]?.v) };
}

/** Officiell prisstatistik (SCB). Villor: kommunnivå. Bostadsrätter: länsnivå. Inga påhittade siffror. */
export async function getPrices(g: Geo): Promise<{ rows: PriceRow[] }> {
  const jobs = [
    scbSeries("BO0501C/FastprisBRFRegionAr", "lan", g.county).then((r) => r && { label: `Bostadsrätter i ${g.county}`, ...r }),
    scbSeries("BO0501B/FastprisSHRegionAr", "kommun", g.city).then((r) => r && { label: `Villor i ${g.city}`, ...r }),
  ];
  const res = await Promise.allSettled(jobs);
  const rows: PriceRow[] = [];
  for (const r of res) if (r.status === "fulfilled" && r.value) rows.push({ label: r.value.label, year: r.value.year, avgTkr: r.value.avg, ch1: r.value.ch1, ch5: r.value.ch5 });
  return { rows };
}
