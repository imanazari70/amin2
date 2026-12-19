import { getCrime, getDaily, getHealthcare, getPrices, getRadon, getSchools, getTransport } from "./data";
import { geocode } from "./geo";
import { parseAddress } from "./parseAddress";
import { getDemographics } from "./scb";
import { getCrimeStatistics } from "./crime-stats";
import { getSchoolRegistry } from "./schools";
import { getFlood, getGeology, getLandslide } from "./environment";
import { getSLDepartures } from "./sl";
import { getRadonMeasurements } from "./radon";

async function section<T>(source: string, job: () => Promise<T>) {
  try { return { status: "ok" as const, source, data: await job() }; }
  catch (error) { return { status: "unavailable" as const, source, data: null, reason: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "source-error" }; }
}

export async function buildReport(query: string) {
  const address = parseAddress(query);
  const geo = await geocode(address);
  if (!geo) return null;
  const slJob = section("SL Transport, Stockholms län", () => getSLDepartures(geo));
  const [transport, healthcare, schools, daily, demographics, crimeStatistics, policeEvents, prices, radon, geology, flood, landslide, schoolRegistry, radonMeasurements] = await Promise.all([
    section("GTFS Sweden (importerad fil) / OpenStreetMap", () => getTransport(geo)),
    section("OpenStreetMap", () => getHealthcare(geo)),
    section("OpenStreetMap + Skolverket", () => getSchools(geo)),
    section("OpenStreetMap", () => getDaily(geo)),
    section("SCB", () => getDemographics(geo)),
    section("Brå och SCB via Kolada", () => getCrimeStatistics(geo)),
    section("Polisen", () => getCrime(geo)),
    section("SCB", () => getPrices(geo)),
    section("SGU, indikativ bedömning", () => getRadon(geo, address.floor)),
    section("SGU", () => getGeology(geo)),
    section("MSB/MCF", () => getFlood(geo)),
    section("SGI", () => getLandslide(geo)),
    section("Skolverket", () => getSchoolRegistry(geo)),
    section("SGU, radon i brunnsvatten", () => getRadonMeasurements(geo)),
  ]);
  return { version: 1, generatedAt: new Date().toISOString(), address: address.label, geo, notes: ["Kommunstatistik beskriver kommunen, inte fastigheten.", "Uppgifter kan vara cachelagrade. Statistikår anges i respektive dataset.", "Avstånd med distanceType=walking följer gångvägnätet; straight anger fågelväg.", "Saknad kartträff betyder inte att en miljörisk saknas.", "GTFS-importen innehåller hållplatser, inte avgångar eller restider.", "Radonbedömning är indikativ och ersätter inte mätning."], sections: { slDepartures: await slJob, transport, healthcare, schools, daily, demographics, crimeStatistics, policeEvents, prices, radon, geology, flood, landslide, schoolRegistry, radonMeasurements } };
}

export function reportCSV(report: NonNullable<Awaited<ReturnType<typeof buildReport>>>) {
  const rows: string[][] = [["section", "field", "value", "source"]];
  function flatten(section: string, field: string, value: unknown, source: string) {
    if (value !== null && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) flatten(section, field ? `${field}.${key}` : key, child, source);
    } else rows.push([section, field, value == null ? "" : String(value), source]);
  }
  rows.push(["report", "address", report.address, ""], ["report", "generatedAt", report.generatedAt, ""]);
  report.notes.forEach((note, index) => rows.push(["report", `notes.${index}`, note, ""]));
  for (const [name, result] of Object.entries(report.sections)) {
    rows.push([name, "status", result.status, result.source]);
    flatten(name, "data", result.data, result.source);
  }
  const escape = (value: string) => `"${(/^[=+@\-\t\r]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
  return "\uFEFF" + rows.map((row) => row.map(escape).join(",")).join("\r\n");
}
