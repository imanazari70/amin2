export type ParsedAddress = {
  raw: string;
  source: "text" | "hemnet";
  street?: string;
  number?: string;
  floor?: number;
  area?: string;
  municipality?: string;
  /** Sökfrågor till geokodning, bästa först */
  queries: string[];
  label: string;
};

const HEMNET = /hemnet\.se\/bostad\/([a-z0-9-]+)/i;
const FLOOR = /(\d+)\s*(?:tr|trappor|vån(?:ing)?)\b\.?/i;
const PROPERTY_WORDS = /^(lagenhet|villa|radhus|parhus|kedjehus|fritidshus|tomt|gard|\d+(?:[.,]\d+)?rum)$/;

const cap = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/** "Stockholms kommun" -> "Stockholm", "Västerås kommun" -> "Västerås" */
export function municipalityToCity(m?: string): string | undefined {
  if (!m) return;
  let n = m.replace(/\s*(kommun|stad)$/i, "").trim();
  if (/[^s]s$/i.test(n) && !/(ås|näs|fors|hus|is)$/i.test(n)) n = n.slice(0, -1);
  return n || undefined;
}

function build(p: Omit<ParsedAddress, "queries" | "label">): ParsedAddress {
  const streetNo = [p.street, p.number].filter(Boolean).join(" ");
  const city = municipalityToCity(p.municipality);
  const firstArea = p.area?.split(/[\/,-]/)[0]?.trim();
  const queries = [
    [streetNo, city, "Sverige"],
    [streetNo, firstArea, "Sverige"],
    [streetNo, "Sverige"],
  ]
    .map((q) => q.filter(Boolean).join(", "))
    .filter((q, i, a) => q && a.indexOf(q) === i);
  const label = [streetNo, p.area, p.municipality].filter(Boolean).join(", ") || p.raw;
  return { ...p, queries, label };
}

function parseHemnet(raw: string, slug: string): ParsedAddress {
  // ex: lagenhet-2rum-hogalid-stockholms-kommun-hornsgatan-153-21234567
  const s = slug.replace(/-\d{5,}$/, "");
  const [before, after] = s.split("-kommun-");
  if (!after) return build({ raw, source: "hemnet", street: cap(s.replace(/-/g, " ")) });
  const words = before.split("-");
  const muni = words.pop();
  const area = words.filter((w) => !PROPERTY_WORDS.test(w)).join(" ");
  const m = after.match(/^(.+?)-(\d+[a-z]?)(?:-|$)/);
  return build({
    raw,
    source: "hemnet",
    street: cap((m?.[1] ?? after).replace(/-/g, " ")),
    number: m?.[2]?.toUpperCase(),
    area: area ? cap(area) : undefined,
    municipality: muni ? `${cap(muni)} kommun` : undefined,
  });
}

export function parseAddress(input: string): ParsedAddress {
  const raw = input.trim().replace(/\s+/g, " ");
  const hm = raw.match(HEMNET);
  if (hm) return parseHemnet(raw, hm[1]);

  let floor: number | undefined;
  let municipality: string | undefined;
  const areaParts: string[] = [];
  const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);

  let first = parts.shift() ?? "";
  const f0 = first.match(FLOOR);
  if (f0) { floor = +f0[1]; first = first.replace(f0[0], "").trim(); }
  const sm = first.match(/^(.+?)\s+(\d+\s?[A-Za-z]?)\b(.*)$/);
  const street = (sm?.[1] ?? first).trim();
  const number = sm?.[2]?.replace(/\s/g, "").toUpperCase();
  if (sm?.[3]?.trim()) areaParts.push(sm[3].trim());

  for (let p of parts) {
    const f = p.match(FLOOR);
    if (f) { floor = +f[1]; p = p.replace(f[0], "").trim(); }
    if (/\b(kommun|stad)$/i.test(p)) { municipality = p; continue; }
    if (p) areaParts.push(p);
  }
  return build({ raw, source: "text", street, number, floor, area: areaParts.join(", ") || undefined, municipality });
}
