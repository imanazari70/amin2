import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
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

export async function readDataset<T>(name: string): Promise<Snapshot<T> | null> {
  try { return JSON.parse(await readFile(path.join(dataDirectory, "datasets", `${name}.json`), "utf8")); }
  catch { return null; }
}

export async function saveJSON(filename: string, value: unknown) {
  await mkdir(path.dirname(filename), { recursive: true });
  const temporary = `${filename}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(value), "utf8");
  await rename(temporary, filename);
}

export async function sourceJSON<T>(url: string, init: RequestInit = {}, ttl = 86400, staleSeconds = 7 * 86400): Promise<T> {
  const key = createHash("sha256").update(url + (init.body ?? "")).digest("hex");
  const active = pending.get(key);
  if (active) return active as Promise<T>;
  const job = (async () => {
    const filename = path.join(dataDirectory, "cache", `${key}.json`);
    let saved: Snapshot<T> | null = null;
    try { saved = JSON.parse(await readFile(filename, "utf8")); } catch {}
    if (saved && Date.now() - Date.parse(saved.downloadedAt) < ttl * 1000) return saved.data;
    try {
      const response = await publicFetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20000), cache: "no-store" });
      if (!response.ok) throw new Error(`Source HTTP ${response.status}: ${new URL(url).hostname}`);
      const data = await response.json() as T;
      if (data && typeof data === "object" && "error" in data) throw new Error(`Source returned an error: ${new URL(url).hostname}`);
      if (data && typeof data === "object" && "remark" in data && data.remark) throw new Error(`Source returned incomplete data: ${new URL(url).hostname}`);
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
