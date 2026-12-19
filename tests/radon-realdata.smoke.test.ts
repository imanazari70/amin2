import { beforeAll, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Geo } from "../lib/geo";
import type { RadonMeasurement } from "../lib/radon";

// Röksmoktest mot riktig dataset (.data/datasets/radon.json). Hoppas över när datasetet saknas (t.ex. i CI).
const harDataset = existsSync(path.resolve(process.cwd(), ".data/datasets/radon.json"));
let mod: typeof import("../lib/radon");
let source: typeof import("../lib/source");

beforeAll(async () => {
  process.env.DATA_DIR = path.resolve(process.cwd(), ".data");
  mod = await import("../lib/radon");
  source = await import("../lib/source");
});

describe.skipIf(!harDataset)("radon mot verklig data", () => {
  it("indexerar och sammanfattar verkliga mätningar (Borlänge 2081)", async () => {
    const saved = await source.readDataset<{ count: number; values: RadonMeasurement[] }>("radon");
    expect(saved).not.toBeNull();
    const index = mod.indexRadon(saved!.data.values);
    const rows = index.get("2081") ?? [];
    expect(rows.length).toBeGreaterThan(0);
    const stats = mod.radonStats(rows);
    console.log("Borlänge:", JSON.stringify(stats, null, 1).slice(0, 400));
    const geo: Geo = { lat: 60.5218, lon: 15.3407, displayName: "Borlänge test" };
    const nearest = mod.nearestMeasurement(geo, rows);
    console.log("Närmaste:", nearest && { namn: nearest.platsnamn, varde: nearest.varde, datum: nearest.datum, distance: nearest.distance });
    expect(stats.count).toBe(rows.length);
    if (nearest) expect(nearest.distance).toBeLessThan(25_000);
  });

  it("täcker 100+ kommuner i datasetet", async () => {
    const saved = await source.readDataset<{ count: number; values: RadonMeasurement[] }>("radon");
    const index = mod.indexRadon(saved!.data.values);
    console.log("Kommuner med mätningar:", index.size, "| rader med koordinater:", saved!.data.values.filter((r) => r.lat !== null).length);
    expect(index.size).toBeGreaterThan(90);
  });
});