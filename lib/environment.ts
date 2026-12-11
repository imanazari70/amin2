import { cache } from "react";
import type { Geo } from "./geo";
import { normalizeRegion } from "./scb";
import { readDataset, sourceJSON } from "./source";

type Ring = number[][];
type Polygon = Ring[];
type Geometry = { type: "Polygon"; coordinates: Polygon } | { type: "MultiPolygon"; coordinates: Polygon[] };
type Feature = { geometry: Geometry; properties: Record<string, unknown> };

function insideRing(lon: number, lat: number, ring: Ring) {
  let inside = false;
  for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current++) {
    const [currentX, currentY] = ring[current];
    const [previousX, previousY] = ring[previous];
    if ((currentY > lat) !== (previousY > lat) && lon < (previousX - currentX) * (lat - currentY) / (previousY - currentY) + currentX) inside = !inside;
  }
  return inside;
}

function contains(geo: Geo, geometry: Geometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  return polygons.some((polygon) => polygon.length > 0 && insideRing(geo.lon, geo.lat, polygon[0]) && !polygon.slice(1).some((hole) => insideRing(geo.lon, geo.lat, hole)));
}

export const getGeology = cache(async (geo: Geo) => {
  const collection = encodeURIComponent(process.env.SGU_BEDROCK_COLLECTION ?? "geologisk-enhet-yta");
  const epsilon = 0.00002;
  const source = `https://api.sgu.se/oppnadata/berggrund50k-250k/ogc/features/v1/collections/${collection}/items?f=json&limit=100&bbox=${geo.lon - epsilon},${geo.lat - epsilon},${geo.lon + epsilon},${geo.lat + epsilon}`;
  const response = await sourceJSON<{ features: Feature[] }>(source, {}, 30 * 86400);
  const feature = response.features.find((candidate) => candidate.geometry && contains(geo, candidate.geometry));
  return { source, bedrock: typeof feature?.properties.bergart_tx === "string" ? feature.properties.bergart_tx : null, properties: feature?.properties ?? null };
});

type Layer = { id: number; name: string; type: string; parentLayerId: number };
type Catalog = { layers: Layer[] };
const FLOOD = "https://gisapp.msb.se/arcgis/rest/services/Oversvamningskarteringar/hotkartor_2026/MapServer";
export const getFlood = cache(async (geo: Geo) => {
  const saved = await readDataset<Catalog>("flood-catalog");
  const catalog = saved?.data ?? await sourceJSON<Catalog>(`${FLOOD}?f=json`, {}, 7 * 86400);
  const root = catalog.layers.find((layer) => layer.parentLayerId === -1 && normalizeRegion(layer.name) === normalizeRegion(geo.city ?? ""));
  const result = { source: FLOOD, status: "unknown" as "unknown" | "hit" | "no-hit", checkedLayers: 0, hits: [] as { layer: string; attributes: Record<string, string> }[], scope: "Hotkartor 2026, utvalda karterade områden. Ingen träff betyder inte att översvämningsrisk saknas." };
  if (!root) return result;
  const descendants = new Set([root.id]);
  for (let iteration = 0; iteration < catalog.layers.length; iteration++) {
    const before = descendants.size;
    for (const layer of catalog.layers) if (descendants.has(layer.parentLayerId)) descendants.add(layer.id);
    if (before === descendants.size) break;
  }
  const layers = catalog.layers.filter((layer) => descendants.has(layer.id) && ["Raster Layer", "Feature Layer"].includes(layer.type)).slice(0, 40);
  if (!layers.length) return result;
  const query = new URLSearchParams({ f: "json", geometry: `${geo.lon},${geo.lat}`, geometryType: "esriGeometryPoint", sr: "4326", layers: `all:${layers.map((layer) => layer.id).join(",")}`, mapExtent: `${geo.lon - 0.001},${geo.lat - 0.001},${geo.lon + 0.001},${geo.lat + 0.001}`, imageDisplay: "800,800,96", tolerance: "0", returnGeometry: "false" });
  const response = await sourceJSON<{ results: { layerId: number; layerName: string; attributes: Record<string, string> }[] }>(`${FLOOD}/identify?${query}`, {}, 7 * 86400);
  if (!Array.isArray(response.results)) throw new Error("Invalid flood response");
  const hits = response.results.filter((entry) => {
    const layer = layers.find((candidate) => candidate.id === entry.layerId);
    if (layer?.type === "Feature Layer") return true;
    return Object.values(entry.attributes).some((value) => /^\d+(?:[.,]\d+)?$/.test(String(value)) && Number(String(value).replace(",", ".")) > 0);
  }).map((entry) => ({ layer: entry.layerName, attributes: entry.attributes }));
  return { ...result, status: hits.length ? "hit" as const : "no-hit" as const, checkedLayers: layers.length, hits };
});

export const getLandslide = cache(async (geo: Geo) => {
  const layers = ["lagergrupp_srk_gotaalv_inkl_detaljerad_geoteknisk_information", "lagergrupp_srk_savean", "_sgi_norsalven_risk", "lagergrupp_srk_angermanalven"].join(",");
  const query = new URLSearchParams({ service: "WMS", version: "1.1.1", request: "GetFeatureInfo", layers, query_layers: layers, info_format: "application/json", feature_count: "30", srs: "EPSG:4326", bbox: `${geo.lon - 0.0001},${geo.lat - 0.0001},${geo.lon + 0.0001},${geo.lat + 0.0001}`, width: "101", height: "101", x: "50", y: "50", buffer: "0" });
  const source = `https://mapsext.sgi.se/geoserver/wms?${query}`;
  const response = await sourceJSON<{ features: { id: string; properties: Record<string, unknown> }[] }>(source, {}, 7 * 86400);
  if (!Array.isArray(response.features)) throw new Error("Invalid SGI response");
  return { source, status: response.features.length ? "hit" : "unknown", hits: response.features.map((feature) => ({ id: feature.id, properties: feature.properties })), scope: "SGI:s skredriskkarteringar för Göta älv, Säveån, Norsälven och Ångermanälven. Begränsad regional täckning, inte en nationell riskbedömning.", map: "https://gis.sgi.se/skredriskkarteringar/" };
});
