import { describe, expect, it } from "vitest";
import { reportCSV } from "../lib/report";

describe("reportCSV", () => {
  const report = {
    address: "Götgatan 50, Stockholm",
    generatedAt: "2026-01-01T00:00:00.000Z",
    notes: ["Testnotis"],
    sections: {
      testsektion: { status: "ok", source: "Testkälla", data: { formel: "=1+1", citat: 'hej "världen"' } },
    },
  } as unknown as Parameters<typeof reportCSV>[0];

  it("börjar med UTF-8 BOM för Excel", () => {
    expect(reportCSV(report).startsWith("\uFEFF")).toBe(true);
  });

  it("skyddar mot formelinjektion och dubblar citattecken", () => {
    const csv = reportCSV(report);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('hej ""världen""');
  });

  it("inkluderar adress, källa och status per sektion", () => {
    const csv = reportCSV(report);
    expect(csv).toContain("Götgatan 50, Stockholm");
    expect(csv).toContain("Testkälla");
    expect(csv).toContain("status");
  });
});