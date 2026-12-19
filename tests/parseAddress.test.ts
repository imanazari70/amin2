import { describe, expect, it } from "vitest";
import { municipalityToCity, parseAddress } from "../lib/parseAddress";

describe("parseAddress", () => {
  it("parsar gate, nummer och ort", () => {
    const p = parseAddress("Götgatan 50, Stockholm");
    expect(p.street).toBe("Götgatan");
    expect(p.number).toBe("50");
    expect(p.label).toBe("Götgatan 50, Stockholm");
    expect(p.queries[0]).toBe("Götgatan 50, Stockholm, Sverige");
  });

  it("parsar våning och kommun", () => {
    const p = parseAddress("Hornsgatan 153, 7tr, Stockholms kommun");
    expect(p.floor).toBe(7);
    expect(p.street).toBe("Hornsgatan");
    expect(p.number).toBe("153");
    expect(p.municipality).toBe("Stockholms kommun");
    expect(municipalityToCity(p.municipality)).toBe("Stockholm");
  });

  it("parsar Hemnet-länk", () => {
    const p = parseAddress("https://www.hemnet.se/bostad/lagenhet-2rum-stockholms-kommun-hornsgatan-153-12345678");
    expect(p.source).toBe("hemnet");
    expect(p.street).toBe("Hornsgatan");
    expect(p.number).toBe("153");
    expect(p.municipality).toBe("Stockholms kommun");
  });

  it("hanterar tom sträng utan krasch", () => {
    const p = parseAddress("");
    expect(p.raw).toBe("");
    expect(Array.isArray(p.queries)).toBe(true);
  });
});