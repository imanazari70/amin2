import { cache } from "react";
import { readDataset, sourceJSON } from "./source";
import type { Geo } from "./geo";

export const SCB_BASE = "https://api.scb.se/OV0104/v1/doris/sv/ssd";
export type PxVariable = { code: string; text: string; values: string[]; valueTexts: string[] };
export type PxMetadata = { title: string; variables: PxVariable[] };
export type PxResult = { columns: { code: string; type: string; text: string }[]; data: { key: string[]; values: string[] }[] };
type PxDataset = { metadata: PxMetadata; result: PxResult };
const POPULATION = "BE/BE0101/BE0101A/BefolkningCKM";
const INCOME = "HE/HE0110/HE0110A/SamForvInk1";
export const normalizeRegion = (name: string) => name.toLocaleLowerCase("sv").replace(/^\d+\s*/, "").replace(/\s+(kommun|län)$/, "").replace(/s$/, "").trim();
export const pxNumber = (value: string | undefined): number | null => value != null && /^-?\d+(?:[.,]\d+)?$/.test(value.trim()) ? Number(value.replace(",", ".")) : null;

export const municipality = cache(async (geo: Geo) => {
  if (!geo.city) throw new Error("Municipality missing");
  const saved = await readDataset<PxDataset>("population");
  const metadata = saved?.data.metadata ?? await sourceJSON<PxMetadata>(`${SCB_BASE}/${POPULATION}`, {}, 7 * 86400);
  const region = metadata.variables.find((variable) => variable.code === "Region")!;
  const index = region.values.findIndex((code, position) => code.length === 4 && normalizeRegion(region.valueTexts[position]) === normalizeRegion(geo.city!));
  if (index < 0) throw new Error("Municipality not found in SCB");
  return { code: region.values[index], name: region.valueTexts[index] };
});

async function dataset(name: string, table: string, code: string, select: (variable: PxVariable) => string[]): Promise<PxDataset> {
  const saved = await readDataset<PxDataset>(name);
  if (saved && Date.now() - Date.parse(saved.downloadedAt) < 35 * 86400 * 1000) return saved.data;
  const url = `${SCB_BASE}/${table}`;
  const metadata = await sourceJSON<PxMetadata>(url, {}, 7 * 86400);
  const query = metadata.variables.map((variable) => ({ code: variable.code, selection: { filter: "item", values: variable.code === "Region" ? [code] : select(variable).filter((value): value is string => Boolean(value)) } }));
  const result = await sourceJSON<PxResult>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, response: { format: "json" } }) }, 7 * 86400);
  if (!Array.isArray(result.data)) throw new Error("Invalid SCB response");
  return { metadata, result };
}

/**
 * Radrader indexerade per kommun-kod så att en adressfråga bara läser sin
 * egen kommuns rader i stället för hela landets dataset. Indexet byggs en
 * gång per resultatobjekt (WeakMap) och släpps när datasetet laddas om.
 */
export type PxRow = { key: string[]; values: string[] };
export function indexResultRows(result: PxResult): Map<string, PxRow[]> {
  const index = new Map<string, PxRow[]>();
  const regionColumn = result.columns.findIndex((column) => column.code === "Region");
  if (regionColumn < 0) return index;
  for (const row of result.data) {
    const region = row.key[regionColumn];
    const list = index.get(region);
    if (list) list.push(row);
    else index.set(region, [row]);
  }
  return index;
}
const rowIndexes = new WeakMap<PxResult, Map<string, PxRow[]>>();
export function rowsForRegion(result: PxResult, code: string): PxRow[] {
  let index = rowIndexes.get(result);
  if (!index) { index = indexResultRows(result); rowIndexes.set(result, index); }
  return index.get(code) ?? [];
}

export const getDemographics = cache(async (geo: Geo) => {
  const region = await municipality(geo);
  const [population, income] = await Promise.allSettled([
    dataset("population", POPULATION, region.code, (variable) => {
      if (variable.code === "Tid") return variable.values.slice(-1);
      if (variable.code === "Alder") return ["TOT5", "-4", ...Array.from({ length: 19 }, (_, index) => `${(index + 1) * 5}-${(index + 1) * 5 + 4}`), "100+5"];
      return [{ Civilstand: "SC", Kon: "TotSa", ContentsCode: "000007ME" }[variable.code]!];
    }),
    dataset("income", INCOME, region.code, (variable) => {
      if (variable.code === "Tid") return variable.values.slice(-1);
      if (variable.code === "ContentsCode") return ["HE0110J7", "HE0110J8"];
      return [{ Kon: "1+2", Alder: "tot20+", Inkomstklass: "TOT" }[variable.code]!];
    }),
  ]);
  let residents: number | null = null;
  let populationYear: string | null = null;
  const ages = [{ label: "0–19 år", count: 0 }, { label: "20–64 år", count: 0 }, { label: "65+ år", count: 0 }];
  if (population.status === "fulfilled") {
    const result = population.value.result;
    const ageIndex = result.columns.findIndex((column) => column.code === "Alder");
    const yearIndex = result.columns.findIndex((column) => column.code === "Tid");
    for (const row of rowsForRegion(result, region.code)) {
      const count = pxNumber(row.values[0]);
      if (count === null) continue;
      populationYear = row.key[yearIndex];
      if (["TotSA", "TOT5"].includes(row.key[ageIndex])) residents = count;
      else {
        const age = parseInt(row.key[ageIndex], 10);
        if (Number.isFinite(age)) ages[age < 20 ? 0 : age < 65 ? 1 : 2].count += count;
      }
    }
  }
  let medianIncome: number | null = null;
  let meanIncome: number | null = null;
  let incomeYear: string | null = null;
  if (income.status === "fulfilled") {
    const result = income.value.result;
    const contentIndex = result.columns.findIndex((column) => column.code === "ContentsCode");
    const yearIndex = result.columns.findIndex((column) => column.code === "Tid");
    for (const row of rowsForRegion(result, region.code)) {
      const value = pxNumber(row.values[0]);
      incomeYear = row.key[yearIndex];
      if (contentIndex >= 0) {
        if (row.key[contentIndex] === "HE0110J8") medianIncome = value;
        if (row.key[contentIndex] === "HE0110J7") meanIncome = value;
      } else {
        const contents = result.columns.filter((column) => column.type === "c");
        medianIncome = pxNumber(row.values[contents.findIndex((column) => column.code === "HE0110J8")]);
        meanIncome = pxNumber(row.values[contents.findIndex((column) => column.code === "HE0110J7")]);
      }
    }
  }
  return { region, residents, populationYear, ages: residents === null ? [] : ages, medianIncome, meanIncome, incomeYear, source: "SCB", populationSource: `${SCB_BASE}/${POPULATION}`, incomeSource: `${SCB_BASE}/${INCOME}` };
});
