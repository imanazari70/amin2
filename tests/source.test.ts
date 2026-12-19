import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let dir: string;
let mod: typeof import("../lib/source");

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "doldafel-test-"));
  process.env.DATA_DIR = dir;
  mod = await import("../lib/source");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(path.join(dir, "datasets"), { recursive: true });
});

afterAll(async () => {
  const { rm } = await import("node:fs/promises");
  await rm(dir, { recursive: true, force: true });
});

const file = (name: string) => path.join(dir, "datasets", `${name}.json`);
const snapshot = <T>(data: T) => ({ source: "test", downloadedAt: new Date().toISOString(), data });

describe("readDataset RAM-cache", () => {
  it("returnerar null när filen saknas", async () => {
    expect(await mod.readDataset("snus")).toBeNull();
  });

  it("cachar i RAM: andra läsningen ger samma objekt utan ny diskläsning", async () => {
    await writeFile(file("ramtest"), JSON.stringify(snapshot({ värde: 1 })));
    const first = await mod.readDataset("ramtest");
    const second = await mod.readDataset("ramtest");
    expect(first?.data).toEqual({ värde: 1 });
    expect(second).toBe(first); // samma referens bekräftar att RAM-cachen träffade
  });

  it("läser om filen när den ändrats (ny mtime)", async () => {
    await writeFile(file("ramtest"), JSON.stringify(snapshot({ värde: 2 })));
    const future = new Date(Date.now() + 5000);
    await utimes(file("ramtest"), future, future);
    const third = await mod.readDataset("ramtest");
    expect(third?.data).toEqual({ värde: 2 });
  });
});

describe("sourceJSON RAM-cache", () => {
  it("hämtaren anropas bara en gång inom ttl", async () => {
    let calls = 0;
    const stub = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ ho: "tjeneste" }), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const original = globalThis.fetch;
    globalThis.fetch = stub;
    try {
      const url = "https://example.test/ramtest1";
      const a = await mod.sourceJSON(url, {}, 3600);
      const b = await mod.sourceJSON(url, {}, 3600);
      expect(a).toEqual(b);
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("hämtar igen efter att ttl löpt ut", async () => {
    let calls = 0;
    const stub = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ körning: calls }), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const original = globalThis.fetch;
    globalThis.fetch = stub;
    try {
      const url = "https://example.test/ramtest2";
      await mod.sourceJSON(url, {}, 0.05); // 50 ms ttl
      await new Promise((resolve) => setTimeout(resolve, 120));
      await mod.sourceJSON(url, {}, 0.05);
      expect(calls).toBe(2);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("skriver filcachen till disk så att den överlever omstarter", async () => {
    const { createHash } = await import("node:crypto");
    const url = "https://example.test/diskcache";
    const expectedName = createHash("sha256").update(url).digest("hex"); // url + tom body
    const original = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true }))) as unknown as typeof fetch;
    try {
      await mod.sourceJSON(url, {}, 3600);
      const cached = JSON.parse(await readFile(path.join(dir, "cache", `${expectedName}.json`), "utf8"));
      expect(cached.data).toEqual({ ok: true });
    } finally {
      globalThis.fetch = original;
    }
  });
});