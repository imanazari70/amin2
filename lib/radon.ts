import { cache } from "react";
import { type Geo, distanceM } from "./geo";
import { municipality } from "./scb";
import { readDataset, type Snapshot } from "./source";

export type RadonMeasurement = {
  kommunkod: string | null;
  kommun: string | null;
  lan: string | null;
  varde: number;
  enhet: string;
  osakerhet: number | null;
  datum: string | null;
  platsnamn: string | null;
  platstyp: string | null;
  lat: number | null;
  lon: number | null;
};
type RadonDataset = { count: number; values: RadonMeasurement[] };

export const RADON_SOURCE = "https://api.sgu.se/oppnadata/grundvattenkvalitet-analysresultat-provplatser-v2";

/**
 * Index per kommun-kod så att en adressfråga bara läser sin egen kommuns
 * mätningar – inte hela landets dataset. Indexet byggs en gång per
 * nedladdad filårgång (downloadedAt) och hålls i RAM.
 */
export function indexRadon(values: RadonMeasurement[]): Map<string, RadonMeasurement[]> {
  const index = new Map<string, RadonMeasurement[]>();
  for (const row of values) {
    if (!row.kommunkod) continue;
    const list = index.get(row.kommunkod);
    if (list) list.push(row);
    else index.set(row.kommunkod, [row]);
  }
  return index;
}

export function radonStats(rows: RadonMeasurement[]) {
  const sorted = rows.map((row) => row.varde).sort((first, second) => first - second);
  const count = sorted.length;
  if (!count) return { count: 0, median: null, min: null, max: null, latest: null };
  const median = count % 2 ? sorted[(count - 1) / 2] : (sorted[count / 2 - 1] + sorted[count / 2]) / 2;
  const dated = rows.filter((row) => row.datum).sort((first, second) => (first.datum! < second.datum! ? 1 : -1));
  return { count, median, min: sorted[0], max: sorted[count - 1], latest: dated[0] ?? null };
}

/** Närmaste registrerade mätplats med offentlig position, inom maxMeters fågelväg. */
export function nearestMeasurement(geo: Geo, rows: RadonMeasurement[], maxMeters = 25_000) {
  let best: (RadonMeasurement & { distance: number }) | null = null;
  for (const row of rows) {
    if (row.lat === null || row.lon === null) continue;
    const distance = distanceM(geo, { lat: row.lat, lon: row.lon });
    if (distance <= maxMeters && (!best || distance < best.distance)) best = { ...row, distance };
  }
  return best;
}

let radonIndex: { downloadedAt: string; index: Map<string, RadonMeasurement[]> } | null = null;
function indexFor(saved: Snapshot<RadonDataset> | null) {
  if (!saved) return null;
  if (!radonIndex || radonIndex.downloadedAt !== saved.downloadedAt) radonIndex = { downloadedAt: saved.downloadedAt, index: indexRadon(saved.data.values ?? []) };
  return radonIndex.index;
}

/**
 * Radon i brunnsvatten (Bq/l) ur SGU:s öppna data för adressens kommun,
 * med närmaste registrerade mätplats. Ersätter inte radonmätning i bostaden.
 */
export const getRadonMeasurements = cache(async (geo: Geo) => {
  const region = await municipality(geo);
  const saved = await readDataset<RadonDataset>("radon");
  const index = indexFor(saved);
  const rows = index?.get(region.code) ?? [];
  return {
    region,
    measurements: rows,
    stats: radonStats(rows),
    nearest: nearestMeasurement(geo, rows),
    downloadedAt: saved?.downloadedAt ?? null,
    source: RADON_SOURCE,
    scope: "Registrerade radonmätningar i brunnsvatten (Bq/l) från SGU:s öppna data. Relevant främst om fastigheten har egen brunn; ersätter inte mätning av radon i luft (Bq/m³).",
  };
});