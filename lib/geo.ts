import type { ParsedAddress } from "./parseAddress";
import { sourceJSON } from "./source";

const UA = `DoldaFel/1.0 (${process.env.CONTACT_EMAIL ?? "kontakt@doldafel.se"})`;
const DAY = 60 * 60 * 24;

export type Geo = { lat: number; lon: number; displayName: string; city?: string; suburb?: string; county?: string; precision?: "address" | "approximate" };
export type Place = { name: string; kind: string; distance: number; lat?: number; lon?: number; distanceType?: "walking" | "straight"; walkingMinutes?: number; source?: string; schoolUnitCode?: string; grades?: string[]; website?: string; lines?: string[] };

export async function geocode(parsed: ParsedAddress): Promise<Geo | null> {
  for (const q of parsed.queries) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=se&addressdetails=1&limit=1&q=${encodeURIComponent(q)}`;
    try {
      type Hit = { lat: string; lon: string; display_name: string; address?: Record<string, string> };
      const [hit] = await sourceJSON<Hit[]>(url, { headers: { "User-Agent": UA, "Accept-Language": "sv" } }, 30 * DAY);
      if (hit) {
        const a = hit.address ?? {};
        return {
          lat: +hit.lat, lon: +hit.lon, displayName: hit.display_name,
          city: a.municipality ?? a.city ?? a.town, suburb: a.suburb ?? a.city_district ?? a.quarter, county: a.state ?? a.county,
          precision: a.house_number ? "address" : "approximate",
        };
      }
    } catch { /* prova nästa sökfråga */ }
  }
  return null;
}

export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371e3, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

type OsmEl = { id?: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const MIRRORS = [
  ...(process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []),
  "https://overpass-api.de/api/interpreter",
  "https://ovp.dresel.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

/** Prövar flera speglar: den publika Overpass-servern ger ofta 429/504 vid parallella anrop. */
export async function overpass(body: string): Promise<OsmEl[]> {
  let last: unknown = new Error("Overpass");
  for (const url of MIRRORS) {
    try {
      const result = await sourceJSON<{ elements?: OsmEl[]; remark?: string }>(url, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(`[out:json][timeout:20];${body}out center;`),
        signal: AbortSignal.timeout(22000),
      }, 7 * DAY);
      if (result.remark || !Array.isArray(result.elements)) throw new Error("Incomplete Overpass response");
      return result.elements;
    } catch (e) { last = e; }
  }
  throw last;
}

export const walkMin = (m: number) => Math.max(1, Math.round(m / 80));

export function toPlaces(geo: Geo, els: OsmEl[], kindOf: (t: Record<string, string>) => string, limit = 8): Place[] {
  const seen = new Set<string>();
  return els
    .map((e) => {
      const p = e.center ?? (e.lat != null ? { lat: e.lat, lon: e.lon! } : null);
      const t = e.tags ?? {};
      const kind = kindOf(t);
      const name = t.name ?? t.ref ?? (kind === "Buss" ? `Busshållplats ${e.id ?? ""}` : "");
      if (!p || !name || !kind) return null;
      return { name, kind, distance: distanceM(geo, p), lat: p.lat, lon: p.lon, distanceType: "straight" as const, source: "OpenStreetMap" };
    })
    .filter((place) => place !== null)
    .sort((a, b) => a.distance - b.distance)
    .filter((p) => { const k = p.kind + p.name; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, limit);
}

export async function walkingDistances(geo: Geo, items: Place[]): Promise<Place[]> {
  if (!items.length) return items;
  const located = items.filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon));
  if (!located.length) return items;
  const coordinates = [geo, ...located].map((point) => `${point.lon},${point.lat}`).join(";");
  const base = process.env.WALK_ROUTER_URL ?? "https://routing.openstreetmap.de/routed-foot";
  try {
    type Matrix = { code: string; distances: (number | null)[][]; durations: (number | null)[][]; sources: { distance: number }[]; destinations: { distance: number }[] };
    const result = await sourceJSON<Matrix>(`${base}/table/v1/foot/${coordinates}?sources=0&annotations=distance,duration`, {}, 7 * DAY);
    if (result.code !== "Ok" || result.sources[0]?.distance > 100) return items;
    return items.map((item) => {
      const index = located.indexOf(item) + 1;
      const meters = result.distances[0]?.[index];
      const seconds = result.durations[0]?.[index];
      if (!index || meters == null || seconds == null || !Number.isFinite(meters) || !Number.isFinite(seconds) || result.destinations[index]?.distance > 100) return item;
      return { ...item, distance: Math.round(meters), walkingMinutes: Math.max(1, Math.round(seconds / 60)), distanceType: "walking" as const };
    }).sort((first, second) => first.distance - second.distance);
  } catch { return items; }
}
