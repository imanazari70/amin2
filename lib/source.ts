import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export type Snapshot<T> = { source: string; downloadedAt: string; data: T };
export const dataDirectory = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
const pending = new Map<string, Promise<unknown>>();
const queues = new Map<string, Promise<unknown>>();

async function publicFetch(url: string, init: RequestInit) {
  const host = new URL(url).hostname;
  if (!["nominatim.openstreetmap.org", "routing.openstreetmap.de"].includes(host)) return fetch(url, init);
  const previous = queues.get(host) ?? Promise.resolve();
  const job = previous.catch(() => {}).then(async () => {
    const response = await fetch(url, init);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    return response;
  });
  queues.set(host, job);
  return job;
}

/**
 * Datasets (befolkning, brott m.m.) är stora filer som tidigare lästes och
 * parsades från disk vid varje förfrågan. De parsas nu en gång och hålls i
 * RAM; ett stat() per anrop (~mikrosekunder) upptäcker om filen ändrats,
 * exempelvis efter `npm run data:sync`, och parsas då om. Samtidiga anrop
 * delas via en pågående läsning.
 */
type RamSnapshot<T> = { snapshot: Snapshot<T>; mtimeMs: number };
const ram = new Map<string, RamSnapshot<unknown>>();
const ramPending = new Map<string, Promise<Snapshot<unknown> | null>>();

export async function readDataset<T>(name: string): Promise<Snapshot<T> | null> {
  const filename = path.join(dataDirectory, "datasets", `${name}.json`);
  let info;
  try { info = await stat(filename); } catch { return null; }
  const cached = ram.get(name) as RamSnapshot<T> | undefined;
  if (cached && cached.mtimeMs === info.mtimeMs) return cached.snapshot;
  const active = ramPending.get(name);
  if (active) return active as Promise<Snapshot<T> | null>;
  const job = (async () => {
    try {
      const snapshot = JSON.parse(await readFile(filename, "utf8")) as Snapshot<T>;
      // Cacha bara om filen var oförändrad under läsningen (atomic rename i saveJSON gör fönstret obefintligt, men vi är defensive).
      const after = await stat(filename);
      if (after.mtimeMs === info.mtimeMs) ram.set(name, { snapshot, mtimeMs: info.mtimeMs });
      return snapshot as Snapshot<unknown>;
    } catch { return null; }
  })();
  ramPending.set(name, job);
  try { return await job as Snapshot<T> | null; } finally { ramPending.delete(name); }
}

/**
 * RAM-cache för slutförda sourceJSON-anrop. Filcachen överlever processomstarter;
 * detta lagret undviker diskläsning och JSON-parsning vid upprepade frågor om
 * samma adress. Bunden till 64 MB; äldsta poster raderas först.
 */
const API_RAM_MAX_BYTES = 64 * 1024 * 1024;
type ApiEntry = { expiresAt: number; bytes: number; data: unknown };
const apiRam = new Map<string, ApiEntry>();
let apiRamBytes = 0;

function apiRamSet(key: string, entry: ApiEntry) {
  const previous = apiRam.get(key);
  if (previous) apiRamBytes -= previous.bytes;
  apiRam.set(key, entry);
  apiRamBytes += entry.bytes;
  for (const [oldest, value] of apiRam) {
    if (apiRamBytes <= API_RAM_MAX_BYTES) break;
    apiRam.delete(oldest);
    apiRamBytes -= value.bytes;
  }
}

export async function saveJSON(filename: string, value: unknown) {
  await mkdir(path.dirname(filename), { recursive: true });
  const temporary = `${filename}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(value), "utf8");
  await rename(temporary, filename);
}

export async function sourceJSON<T>(url: string, init: RequestInit = {}, ttl = 86400, staleSeconds = 7 * 86400): Promise<T> {
  const key = createHash("sha256").update(url + (init.body ?? "")).digest("hex");
  const hit = apiRam.get(key);
  if (hit) {
    if (hit.expiresAt > Date.now()) {
      apiRam.delete(key); apiRam.set(key, hit); // gör om till mest nyligen använd
      return hit.data as T;
    }
    apiRam.delete(key); apiRamBytes -= hit.bytes;
  }
  const active = pending.get(key);
  if (active) return active as Promise<T>;
  const job = (async () => {
    const filename = path.join(dataDirectory, "cache", `${key}.json`);
    let saved: Snapshot<T> | null = null;
    try { saved = JSON.parse(await readFile(filename, "utf8")); } catch {}
    if (saved && Date.now() - Date.parse(saved.downloadedAt) < ttl * 1000) {
      apiRamSet(key, { expiresAt: Date.now() + ttl * 1000, bytes: JSON.stringify(saved.data).length * 2, data: saved.data });
      return saved.data;
    }
    try {
      const response = await publicFetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20000), cache: "no-store" });
      if (!response.ok) throw new Error(`Source HTTP ${response.status}: ${new URL(url).hostname}`);
      const text = await response.text();
      const data = JSON.parse(text) as T;
      if (data && typeof data === "object" && "error" in data) throw new Error(`Source returned an error: ${new URL(url).hostname}`);
      if (data && typeof data === "object" && "remark" in data && data.remark) throw new Error(`Source returned incomplete data: ${new URL(url).hostname}`);
      apiRamSet(key, { expiresAt: Date.now() + ttl * 1000, bytes: text.length * 2, data });
      try { await saveJSON(filename, { source: url, downloadedAt: new Date().toISOString(), data }); } catch {}
      return data;
    } catch (error) {
      if (saved && Date.now() - Date.parse(saved.downloadedAt) < (ttl + staleSeconds) * 1000) return saved.data;
      throw error;
    }
  })();
  pending.set(key, job);
  try { return await job; } finally { pending.delete(key); }
}