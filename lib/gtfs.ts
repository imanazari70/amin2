import { type Geo, type Place, distanceM, walkingDistances } from "./geo";
import { readDataset } from "./source";

export type TransitStops = { stops: { id: string; name: string; lat: number; lon: number }[]; validFrom?: string; validUntil?: string };
export async function getGtfsStops(geo: Geo): Promise<Place[] | null> {
  const saved = await readDataset<TransitStops>("gtfs-stops");
  if (!saved) return null;
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  if ((saved.data.validUntil && saved.data.validUntil < today) || (saved.data.validFrom && saved.data.validFrom > today) || Date.now() - Date.parse(saved.downloadedAt) > 7 * 86400 * 1000) return null;
  const stops: Place[] = saved.data.stops.map((stop) => ({ name: stop.name, kind: "Hållplats", lat: stop.lat, lon: stop.lon, distance: distanceM(geo, stop), distanceType: "straight", source: "GTFS Sweden / Samtrafiken" }));
  const nearby = stops.filter((stop) => stop.distance <= 800).sort((first, second) => first.distance - second.distance).slice(0, 8);
  if (!nearby.length) return null;
  return walkingDistances(geo, nearby);
}
