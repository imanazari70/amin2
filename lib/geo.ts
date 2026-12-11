import type { ParsedAddress } from "./parseAddress";

const UA = `DoldaFel/1.0 (${process.env.CONTACT_EMAIL ?? "kontakt@doldafel.se"})`;
const DAY = 60 * 60 * 24;

export type Geo = { lat: number; lon: number; displayName: string; city?: string; suburb?: string; county?: string };
export type Place = { name: string; kind: string; distance: number };

export async function geocode(parsed: ParsedAddress): Promise<Geo | null> {
  for (const q of parsed.queries) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=se&addressdetails=1&limit=1&q=${encodeURIComponent(q)}`;
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "sv" }, next: { revalidate: 30 * DAY } });
      if (!r.ok) continue;
      const [hit] = await r.json();
      if (hit) {
        const a = hit.address ?? {};
        return {
          lat: +hit.lat, lon: +hit.lon, displayName: hit.display_name,
          city: a.municipality ?? a.city ?? a.town, suburb: a.suburb ?? a.city_district ?? a.quarter, county: a.state,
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

type OsmEl = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

/** Prövar flera speglar: den publika Overpass-servern ger ofta 429/504 vid parallella anrop. */
export async function overpass(body: string): Promise<OsmEl[]> {
  let last: unknown = new Error("Overpass");
  for (const url of MIRRORS) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(`[out:json][timeout:25];${body}out center tags;`),
        signal: AbortSignal.timeout(22000),
        next: { revalidate: 7 * DAY },
      });
      if (r.ok) return (await r.json()).elements ?? [];
      last = new Error(`Overpass ${r.status}`);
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
      if (!p || !t.name) return null;
      return { name: t.name, kind: kindOf(t), distance: distanceM(geo, p) };
    })
    .filter((p): p is Place => !!p)
    .sort((a, b) => a.distance - b.distance)
    .filter((p) => { const k = p.kind + p.name; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, limit);
}
