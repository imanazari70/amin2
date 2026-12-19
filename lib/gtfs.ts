import { type Geo, type Place, distanceM, walkingDistances } from "./geo";
import { readDataset } from "./source";

export type TransitStops = { stops: { id: string; name: string; lat: number; lon: number }[]; validFrom?: string; validUntil?: string };

/**
 * Hållplatslistan hålls i RAM (readDataset) och förfrågningar gör en billig
 * lat/lon-rutan före haversine-beräkningen, så endast hållplatser som kan
 * ligga inom 800 m fågelväg beräknas – inte hela Sveriges ~30 000
 * hållplatser.
 */
export async function getGtfsStops(geo: Geo): Promise<Place[] | null> {
  const saved = await readDataset<TransitStops>("gtfs-stops");
  if (!saved) return null;
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  if ((saved.data.validUntil && saved.data.validUntil < today) || (saved.data.validFrom && saved.data.validFrom > today) || Date.now() - Date.parse(saved.downloadedAt) > 7 * 86400 * 1000) return null;
  const dLat = 800 / 111_320;
  const dLon = dLat / Math.max(0.01, Math.cos((geo.lat * Math.PI) / 180));
  const candidates = saved.data.stops.filter((stop) => Math.abs(stop.lat - geo.lat) <= dLat && Math.abs(stop.lon - geo.lon) <= dLon);
  const stops: Place[] = candidates.map((stop) => ({ name: stop.name, kind: "Hållplats", lat: stop.lat, lon: stop.lon, distance: distanceM(geo, stop), distanceType: "straight", source: "GTFS Sweden / Samtrafiken" }));
  const nearby = stops.sort((first, second) => first.distance - second.distance).slice(0, 8);
  if (!nearby.length) return null;
  return walkingDistances(geo, nearby);
}