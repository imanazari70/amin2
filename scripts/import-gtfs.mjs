import { createWriteStream } from "node:fs";
import { mkdir, readFile, stat, writeFile, rename } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const root = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
let input = process.argv[2];
const source = "https://opendata.samtrafiken.se/gtfs-sweden/sweden.zip";
if (!input) {
  const key = process.env.TRAFIKLAB_GTFS_KEY;
  if (!key) throw new Error("Ange sökvägen till en GTFS ZIP/mapp eller sätt TRAFIKLAB_GTFS_KEY (gratis nyckel från Trafiklab).");
  await mkdir(path.join(root, "downloads"), { recursive: true });
  input = path.join(root, "downloads", "gtfs-sweden.zip");
  const temporary = `${input}.${randomUUID()}.tmp`;
  const response = await fetch(`${source}?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(300000) });
  if (!response.ok || !response.body) throw new Error(`GTFS download HTTP ${response.status}`);
  let bytes = 0;
  const limiter = new Transform({ transform(chunk, encoding, callback) { bytes += chunk.length; callback(bytes > 600 * 1024 * 1024 ? new Error("GTFS archive exceeds 600 MB") : null, chunk); } });
  await pipeline(Readable.fromWeb(response.body), limiter, createWriteStream(temporary));
  await rename(temporary, input);
}

function csv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (character === "," || character === "\n")) {
      row.push(field.replace(/\r$/, "")); field = "";
      if (character === "\n") { rows.push(row); row = []; }
    } else field += character;
  }
  if (quoted) throw new Error("Invalid quoted CSV field");
  if (field || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const headers = rows.shift()?.map((header) => header.replace(/^\uFEFF/, ""));
  if (!headers) throw new Error("Empty CSV file");
  return rows.filter((entry) => entry.length === headers.length).map((entry) => Object.fromEntries(headers.map((header, index) => [header, entry[index]])));
}

const information = await stat(input);
if (information.size > 600 * 1024 * 1024) throw new Error("GTFS archive exceeds 600 MB");
const archive = information.isDirectory() ? null : await readFile(input);
function member(name) {
  let end = -1;
  for (let position = archive.length - 22; position >= Math.max(0, archive.length - 65557); position--) {
    if (archive.readUInt32LE(position) === 0x06054b50) { end = position; break; }
  }
  if (end < 0) throw new Error("Invalid GTFS ZIP archive");
  let offset = archive.readUInt32LE(end + 16);
  const entries = archive.readUInt16LE(end + 10);
  for (let index = 0; index < entries; index++) {
    if (offset + 46 > archive.length || archive.readUInt32LE(offset) !== 0x02014b50) throw new Error("Invalid ZIP directory");
    const filenameLength = archive.readUInt16LE(offset + 28);
    const filename = archive.subarray(offset + 46, offset + 46 + filenameLength).toString("utf8");
    if (filename === name || filename.endsWith(`/${name}`)) {
      const method = archive.readUInt16LE(offset + 10);
      const compressedSize = archive.readUInt32LE(offset + 20);
      const expandedSize = archive.readUInt32LE(offset + 24);
      if (expandedSize > 32 * 1024 * 1024) throw new Error("GTFS member exceeds 32 MB");
      const local = archive.readUInt32LE(offset + 42);
      if (local + 30 > archive.length || archive.readUInt32LE(local) !== 0x04034b50) throw new Error("Invalid ZIP member");
      const start = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28);
      const compressed = archive.subarray(start, start + compressedSize);
      const buffer = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed, { maxOutputLength: 32 * 1024 * 1024 }) : null;
      if (!buffer || buffer.length !== expandedSize) throw new Error("Unsupported or invalid ZIP compression");
      return buffer.toString("utf8");
    }
    offset += 46 + filenameLength + archive.readUInt16LE(offset + 30) + archive.readUInt16LE(offset + 32);
  }
  return null;
}
async function textFile(name) {
  if (archive) return member(name);
  try { return await readFile(path.join(input, name), "utf8"); } catch { return null; }
}
const text = await textFile("stops.txt");
if (!text) throw new Error("GTFS stops.txt missing");
const records = csv(text);
const stops = records.filter((stop) => !stop.parent_station && ["", "0", "1", undefined].includes(stop.location_type)).flatMap((stop) => {
  const lat = Number(stop.stop_lat), lon = Number(stop.stop_lon);
  if (!stop.stop_id || !stop.stop_name || !stop.stop_lat || !stop.stop_lon || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < 54 || lat > 70 || lon < 10 || lon > 25) return [];
  return [{ id: stop.stop_id, name: stop.stop_name, lat, lon }];
});
if (!stops.length) throw new Error("No valid Swedish GTFS stops found");
const feedText = await textFile("feed_info.txt");
const feed = feedText ? csv(feedText)[0] : null;
const data = { stops, validFrom: feed?.feed_start_date, validUntil: feed?.feed_end_date };
await mkdir(path.join(root, "datasets"), { recursive: true });
const output = path.join(root, "datasets", "gtfs-stops.json");
const temporary = `${output}.${randomUUID()}.tmp`;
await writeFile(temporary, JSON.stringify({ source: process.argv[2] ? "GTFS file imported locally" : source, downloadedAt: new Date().toISOString(), data }));
await rename(temporary, output);
console.log(`Imported ${stops.length} stops to ${output}. Timetables and departures are not imported.`);
