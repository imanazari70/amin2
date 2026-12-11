import { cache } from "react";
import { type Geo, type Place } from "./geo";
import { municipality } from "./scb";
import { sourceJSON } from "./source";

const BASE = "https://api.skolverket.se/skolenhetsregistret/v2/school-units";
type School = { name: string; schoolUnitCode: string; status: string };
type SchoolInfo = { data: { attributes: { displayName: string; schoolTypes: string[]; schoolTypeProperties?: { gr?: { grades: string[] } }; url?: string; addresses?: { type: string; geoCoordinates?: { latitude: string; longitude: string } }[] } } };
const schoolName = (name: string) => name.toLocaleLowerCase("sv").replace(/[^a-zåäö0-9]/g, "");

export const getSchoolRegistry = cache(async (geo: Geo) => {
  const region = await municipality(geo);
  const source = `${BASE}?municipality_code=${region.code}&status=AKTIV`;
  const response = await sourceJSON<{ data: { attributes: School[] } }>(source, {}, 7 * 86400);
  if (!Array.isArray(response.data?.attributes)) throw new Error("Invalid school registry");
  return { region, schools: response.data.attributes, source };
});

export async function enrichSchools(geo: Geo, places: Place[]): Promise<Place[]> {
  try {
    const registry = await getSchoolRegistry(geo);
    return await Promise.all(places.map(async (place) => {
      if (place.kind === "Förskola") return place;
      const candidates = registry.schools.filter((school) => schoolName(school.name) === schoolName(place.name));
      if (candidates.length !== 1) return place;
      const school = candidates[0];
      try {
        const info = await sourceJSON<SchoolInfo>(`${BASE}/${school.schoolUnitCode}`, {}, 7 * 86400);
        const attributes = info.data.attributes;
        return { ...place, schoolUnitCode: school.schoolUnitCode, grades: attributes.schoolTypeProperties?.gr?.grades, website: attributes.url, source: "Skolverket + OpenStreetMap" };
      } catch { return { ...place, schoolUnitCode: school.schoolUnitCode, source: "Skolverket + OpenStreetMap" }; }
    }));
  } catch { return places; }
}
