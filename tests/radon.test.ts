import { describe, expect, it } from "vitest";
import type { Geo } from "../lib/geo";
import { indexRadon, nearestMeasurement, radonStats, type RadonMeasurement } from "../lib/radon";

const row = (overrides: Partial<RadonMeasurement> = {}): RadonMeasurement => ({
  kommunkod: "0180", kommun: "STOCKHOLM", lan: "STOCKHOLMS LÄN", varde: 50, enhet: "Bq.l-1",
  osakerhet: null, datum: "2020-01-01", platsnamn: "Testbrunn", platstyp: "brunn", lat: null, lon: null,
  ...overrides,
});

describe("indexRadon", () => {
  it("grupperar mätningar per kommun-kod och hoppar över rader utan kod", () => {
    const index = indexRadon([row(), row({ kommunkod: "1489" }), row({ kommunkod: null })]);
    expect(index.get("0180")).toHaveLength(1);
    expect(index.get("1489")).toHaveLength(1);
    expect([...index.keys()]).toEqual(["0180", "1489"]);
  });
});

describe("radonStats", () => {
  it("beräknar antal, median, min/max och senaste mätning", () => {
    const stats = radonStats([row({ varde: 10, datum: "2019-05-01" }), row({ varde: 30, datum: "2021-06-01" }), row({ varde: 20 })]);
    expect(stats.count).toBe(3);
    expect(stats.median).toBe(20);
    expect(stats.min).toBe(10);
    expect(stats.max).toBe(30);
    expect(stats.latest?.datum).toBe("2021-06-01");
  });

  it("medelvärderar de två mittersta vid jämnt antal mätningar", () => {
    expect(radonStats([row({ varde: 10 }), row({ varde: 30 })]).median).toBe(20);
  });

  it("hanterar tomt underlag", () => {
    expect(radonStats([])).toEqual({ count: 0, median: null, min: null, max: null, latest: null });
  });
});

describe("nearestMeasurement", () => {
  const geo: Geo = { lat: 59.3293, lon: 18.0686, displayName: "test" };

  it("hittar närmaste punkt med koordinater inom urvald radie", () => {
    const near = row({ lat: 59.33, lon: 18.07 });
    const far = row({ lat: 60.43, lon: 15.43 });
    const hidden = row({ lat: null, lon: null });
    const best = nearestMeasurement(geo, [far, hidden, near]);
    expect(best).not.toBeNull();
    expect(best!.distance).toBeLessThan(500);
    expect(best!.platsnamn).toBe("Testbrunn");
  });

  it("returnerar null när inget ligger inom radien eller koordinater saknas", () => {
    expect(nearestMeasurement(geo, [row({ lat: 60.43, lon: 15.43 })])).toBeNull();
    expect(nearestMeasurement(geo, [row()])).toBeNull();
  });
});