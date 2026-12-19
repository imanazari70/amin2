import { cache } from "react";
import { distanceM, type Geo } from "./geo";
import { readDataset, sourceJSON } from "./source";

type Site = { id: number; name: string; lat: number; lon: number; valid?: { from?: string; to?: string } };
type Departure = { destination: string; display: string; scheduled: string; expected: string; state: string; line: { designation: string; transport_mode: string }; deviations?: { message: string }[] };
const base = "https://transport.integration.sl.se/v1";

export const getSLDepartures = cache(async (geo: Geo) => {
  if (!/stockholm/i.test(geo.county ?? geo.city ?? "")) return null;
  const saved = await readDataset<Site[]>("sl-sites");
  const sites = saved && Date.now() - Date.parse(saved.downloadedAt) < 7 * 86400000
    ? saved.data : await sourceJSON<Site[]>(`${base}/sites?expand=true`, {}, 7 * 86400);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
  // Billig lat/lon-ruta före haversine: endast hållplatser inom 1,5 km fågelväg beräknas.
  const dLat = 1500 / 111_320;
  const dLon = dLat / Math.max(0.01, Math.cos((geo.lat * Math.PI) / 180));
  const nearby = sites.filter((site) => Math.abs(site.lat - geo.lat) <= dLat && Math.abs(site.lon - geo.lon) <= dLon && Number.isFinite(site.lat) && Number.isFinite(site.lon) && (!site.valid?.from || site.valid.from.slice(0, 10) <= today) && (!site.valid?.to || site.valid.to.slice(0, 10) >= today))
    .map((site) => ({ id: site.id, name: site.name, distance: distanceM(geo, site), distanceType: "straight" as const }))
    .filter((site) => site.distance <= 1500).sort((first, second) => first.distance - second.distance).slice(0, 5);
  if (!nearby.length) return { sites: nearby, departures: [], source: base, checkedAt: new Date().toISOString(), departuresAvailable: false };
  const source = `${base}/sites/${nearby[0].id}/departures?forecast=30`;
  try {
    const data = await sourceJSON<{ departures: Departure[] }>(source, {}, 30, 0);
    if (!Array.isArray(data.departures)) throw new Error("Invalid SL departures");
    return { sites: nearby, departures: data.departures.slice(0, 8), source, checkedAt: new Date().toISOString(), departuresAvailable: true };
  } catch {
    return { sites: nearby, departures: [], source, checkedAt: new Date().toISOString(), departuresAvailable: false };
  }
});
