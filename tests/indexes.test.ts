import { describe, expect, it } from "vitest";
import { indexCrime } from "../lib/crime-stats";
import { indexResultRows, rowsForRegion } from "../lib/scb";

describe("indexCrime", () => {
  const entries = [
    { kpi: "N07540", period: 2024, municipality: "0180", values: [{ gender: "T", value: 4200 }] },
    { kpi: "N07403", period: 2024, municipality: "0180", values: [{ gender: "T", value: 900 }] },
    { kpi: "N07540", period: 2023, municipality: "0180", values: [{ gender: "T", value: 4100 }] },
    { kpi: "N07540", period: 2024, municipality: "1489", values: [{ gender: "T", value: 3100 }] },
  ];

  it("grupperar poster per kommun så att frågor bara läser sin egen kommun", () => {
    const index = indexCrime(entries);
    expect([...index.keys()].sort()).toEqual(["0180", "1489"]);
    expect(index.get("0180")).toHaveLength(3);
    expect(index.get("1489")).toHaveLength(1);
    expect(index.get("9999")).toBeUndefined();
  });

  it("bevarar alla kpi-flaggor inom en kommun", () => {
    const index = indexCrime(entries);
    const kpis = new Set((index.get("0180") ?? []).map((entry) => entry.kpi));
    expect(kpis).toEqual(new Set(["N07540", "N07403"]));
  });
});

describe("indexResultRows / rowsForRegion", () => {
  const result = {
    columns: [
      { code: "Region", type: "T", text: "Region" },
      { code: "Tid", type: "T", text: "År" },
      { code: "ContentsCode", type: "C", text: "Innehåll" },
    ],
    data: [
      { key: ["0180", "2024", "000007ME"], values: ["1000"] },
      { key: ["0180", "2023", "000007ME"], values: ["980"] },
      { key: ["1489", "2024", "000007ME"], values: ["500"] },
    ],
  };

  it("indexerar rader per kommun-kod", () => {
    const index = indexResultRows(result);
    expect(index.get("0180")).toHaveLength(2);
    expect(index.get("1489")).toHaveLength(1);
  });

  it("rowsForRegion ger bara kommunens rader och cachen är stabil", () => {
    expect(rowsForRegion(result, "0180")).toHaveLength(2);
    expect(rowsForRegion(result, "0180")).toBe(rowsForRegion(result, "0180")); // samma index
    expect(rowsForRegion(result, "9999")).toEqual([]);
  });

  it("hanterar resultat utan Region-kolumn", () => {
    const utanRegion = { columns: [{ code: "Tid", type: "T", text: "År" }], data: [] };
    expect(indexResultRows(utanRegion).size).toBe(0);
    expect(rowsForRegion(utanRegion, "0180")).toEqual([]);
  });
});