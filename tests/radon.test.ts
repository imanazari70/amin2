import { describe, expect, it } from "vitest";
import type { Geo } from "../lib/geo";
import { bedrockLevel, indexRadon, nearestMeasurement, overallLevel, radonStats, RADON_LEVEL_META, scalePosition, waterLevel, type RadonMeasurement } from "../lib/radon";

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

describe("waterLevel", () => {
  it("grönt vid och under screeningsnivån 100 Bq/l", () => {
    expect(waterLevel(0)).toBe("green");
    expect(waterLevel(99.9)).toBe("green");
    expect(waterLevel(100)).toBe("green");
  });

  it("gult över 100 upp till riktvärdet 1 000 Bq/l", () => {
    expect(waterLevel(100.1)).toBe("yellow");
    expect(waterLevel(168)).toBe("yellow");
    expect(waterLevel(1000)).toBe("yellow");
  });

  it("rött över riktvärdet 1 000 Bq/l", () => {
    expect(waterLevel(1000.1)).toBe("red");
    expect(waterLevel(5000)).toBe("red");
  });

  it("unknown utan mätvärden", () => {
    expect(waterLevel(null)).toBe("unknown");
  });
});

describe("bedrockLevel", () => {
  it("mappar berggrundens indikativa nivåer", () => {
    expect(bedrockLevel("Förhöjd")).toBe("red");
    expect(bedrockLevel("Måttlig")).toBe("yellow");
    expect(bedrockLevel("Osäker")).toBe("unknown");
    expect(bedrockLevel("Något annat")).toBe("unknown");
  });
});

describe("overallLevel", () => {
  it("tar den värsta komponenten", () => {
    expect(overallLevel(["green", "yellow"])).toBe("yellow");
    expect(overallLevel(["green", "red"])).toBe("red");
    expect(overallLevel(["yellow", "unknown"])).toBe("yellow");
    expect(overallLevel(["green", "unknown"])).toBe("green");
    expect(overallLevel(["unknown", "unknown"])).toBe("unknown");
  });
});

describe("scalePosition", () => {
  it("placerar markörer på den brutna skalan", () => {
    expect(scalePosition(0)).toBe(0);
    expect(scalePosition(100)).toBeCloseTo(45);
    expect(scalePosition(1000)).toBeCloseTo(80);
    expect(scalePosition(2000)).toBeCloseTo(100);
    expect(scalePosition(99999)).toBe(100);
    const mid = scalePosition(550);
    expect(mid).toBeGreaterThan(45);
    expect(mid).toBeLessThan(80);
  });
});

describe("RADON_LEVEL_META", () => {
  it("har etikett och not för varje nivå", () => {
    for (const key of ["green", "yellow", "red", "unknown"] as const) {
      expect(RADON_LEVEL_META[key].label).toBeTruthy();
      expect(RADON_LEVEL_META[key].note).toBeTruthy();
    }
  });
});