import { cache } from "react";
import type { Geo } from "./geo";
import { municipality } from "./scb";
import { readDataset, sourceJSON } from "./source";

type Entry = { kpi: string; period: number; municipality: string; values: { gender: string; value: number | null; isdeleted?: boolean }[] };
const indicators = [
  { code: "N07540", label: "Anmälda brott totalt" },
  { code: "N07403", label: "Anmälda våldsbrott" },
  { code: "N07546", label: "Anmälda bostadsinbrott" },
];

export const getCrimeStatistics = cache(async (geo: Geo) => {
  const region = await municipality(geo);
  const saved = await readDataset<{ values: Entry[] }>("crime");
  const results = await Promise.allSettled(indicators.map(async (indicator) => {
    let entries = saved && Date.now() - Date.parse(saved.downloadedAt) < 35 * 86400 * 1000
      ? saved.data.values.filter((entry) => entry.municipality === region.code && entry.kpi === indicator.code)
      : [];
    if (!entries.length) {
      const response = await sourceJSON<{ values: Entry[] }>(`https://api.kolada.se/v3/data/kpi/${indicator.code}/municipality/${region.code}`, {}, 7 * 86400);
      entries = response.values;
    }
    const rows = entries.flatMap((entry) => entry.values.filter((value) => value.gender === "T" && !value.isdeleted && value.value !== null && Number.isFinite(value.value)).map((value) => ({ year: entry.period, value: value.value! })));
    rows.sort((first, second) => second.year - first.year);
    return { ...indicator, latest: rows[0] ?? null, source: `https://api.kolada.se/v3/data/kpi/${indicator.code}/municipality/${region.code}` };
  }));
  return { region, rows: results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []), unit: "antal per 100 000 invånare", source: "Brå och SCB via Kolada", downloadedAt: saved?.downloadedAt ?? null };
});
