import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const directory = path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "datasets");
await mkdir(directory, { recursive: true });
const base = "https://api.scb.se/OV0104/v1/doris/sv/ssd";
const selected = process.argv.slice(2);
async function json(url, init = {}) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${new URL(url).hostname}`);
  const data = await response.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  return data;
}
async function save(name, source, data) {
  const filename = path.join(directory, `${name}.json`);
  const temporary = `${filename}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify({ source, downloadedAt: new Date().toISOString(), data }));
  await rename(temporary, filename);
  console.log(`${name}: saved ${filename}`);
}
async function scb(name, table, choose) {
  const url = `${base}/${table}`;
  const metadata = await json(url);
  const query = metadata.variables.map((variable) => ({ code: variable.code, selection: { filter: "item", values: variable.code === "Region" ? variable.values.filter((code) => code.length === 4) : choose(variable) } }));
  for (const entry of query) if (!entry.selection.values?.length) throw new Error(`Missing selection ${entry.code}`);
  const result = await json(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, response: { format: "json" } }) });
  if (!Array.isArray(result.data) || !result.data.length) throw new Error("Empty SCB dataset");
  await save(name, url, { metadata, result });
}
const jobs = {
  sl: async () => {
    const url = "https://transport.integration.sl.se/v1/sites?expand=true";
    const data = await json(url);
    if (!Array.isArray(data) || !data.length) throw new Error("Invalid SL sites");
    await save("sl-sites", url, data);
  },
  population: () => scb("population", "BE/BE0101/BE0101A/BefolkningCKM", (variable) => {
    if (variable.code === "Tid") return variable.values.slice(-1);
    if (variable.code === "Alder") return ["TOT5", "-4", ...Array.from({ length: 19 }, (_, index) => `${(index + 1) * 5}-${(index + 1) * 5 + 4}`), "100+5"];
    return [{ Civilstand: "SC", Kon: "TotSa", ContentsCode: "000007ME" }[variable.code]].filter(Boolean);
  }),
  income: () => scb("income", "HE/HE0110/HE0110A/SamForvInk1", (variable) => {
    if (variable.code === "Tid") return variable.values.slice(-1);
    if (variable.code === "ContentsCode") return ["HE0110J7", "HE0110J8"];
    return [{ Kon: "1+2", Alder: "tot20+", Inkomstklass: "TOT" }[variable.code]].filter(Boolean);
  }),
  schools: async () => {
    const url = "https://api.skolverket.se/skolenhetsregistret/v2/school-units?status=AKTIV";
    const data = await json(url);
    if (!Array.isArray(data.data?.attributes)) throw new Error("Invalid school registry");
    await save("schools", url, data);
  },
  crime: async () => {
    const codes = ["N07540", "N07403", "N07546"];
    const metadata = await json(`https://api.kolada.se/v3/kpi/${codes.join(",")}`);
    const data = [];
    for (const code of codes) {
      let url = `https://api.kolada.se/v3/data/kpi/${code}/year/${new Date().getFullYear() - 1}`;
      while (url) {
        const page = await json(url);
        data.push(...page.values);
        url = page.next_url;
      }
    }
    if (!data.length) throw new Error("Empty crime dataset");
    await save("crime", "https://api.kolada.se/v3", { metadata: metadata.values, values: data });
  },
  flood: async () => {
    const url = "https://gisapp.msb.se/arcgis/rest/services/Oversvamningskarteringar/hotkartor_2026/MapServer";
    const data = await json(`${url}?f=json`);
    if (!Array.isArray(data.layers)) throw new Error("Invalid flood catalog");
    await save("flood-catalog", url, data);
  },
  sgi: async () => {
    const url = "https://gis.sgi.se/hajk-api/v2/config/skredriskkarteringar";
    await save("sgi-catalog", url, await json(url));
  },
  radon: async () => {
    const root = "https://api.sgu.se/oppnadata/grundvattenkvalitet-analysresultat-provplatser-v2/ogc/features/v1/collections";
    const analyses = [];
    let url = `${root}/analysresultat/items?f=json&limit=500&filter=${encodeURIComponent("parameternamn='Radon'")}`;
    while (url) {
      const page = await json(url);
      analyses.push(...(page.features ?? []));
      url = page.links?.find((link) => link.rel === "next")?.href ?? null;
    }
    if (!analyses.length) throw new Error("Empty SGU radon dataset");
    const uuids = [...new Set(analyses.map((feature) => feature.properties.provplatsuuid).filter(Boolean))];
    const positions = new Map();
    for (let start = 0; start < uuids.length; start += 50) {
      const filter = `provplatsuuid IN (${uuids.slice(start, start + 50).map((uuid) => `'${uuid}'`).join(",")})`;
      let siteUrl = `${root}/provplatser/items?f=json&limit=200&filter=${encodeURIComponent(filter)}`;
      while (siteUrl) {
        const page = await json(siteUrl);
        for (const feature of page.features ?? []) {
          const coordinates = feature.geometry?.coordinates;
          if (Array.isArray(coordinates) && coordinates.length >= 2) positions.set(feature.properties.provplatsuuid, { lat: coordinates[1], lon: coordinates[0] });
        }
        siteUrl = page.links?.find((link) => link.rel === "next")?.href ?? null;
      }
    }
    const values = analyses.map((feature) => {
      const p = feature.properties;
      const position = positions.get(p.provplatsuuid) ?? null;
      return {
        kommunkod: p.kommunkod ?? null,
        kommun: p.kommun ?? null,
        lan: p.lan ?? null,
        varde: typeof p.matvardetal === "number" ? p.matvardetal : null,
        enhet: p.enhet ?? "Bq.l-1",
        osakerhet: p.matosakerhet != null ? Number(p.matosakerhet) : null,
        datum: p.provtagningsdatum ? String(p.provtagningsdatum).slice(0, 10) : null,
        platsnamn: p.provplatsnamn ?? null,
        platstyp: p.provplatstyp ?? null,
        lat: position?.lat ?? null,
        lon: position?.lon ?? null,
      };
    }).filter((row) => row.varde !== null);
    if (!values.length) throw new Error("No numeric SGU radon values");
    await save("radon", root, { count: values.length, values });
  },
};
let failed = false;
for (const [name, job] of Object.entries(jobs)) {
  if (selected.length && !selected.includes(name)) continue;
  try { await job(); } catch (error) { failed = true; console.error(`${name}: ${error.message}`); }
}
if (failed) process.exitCode = 1;
