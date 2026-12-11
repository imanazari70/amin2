// Kör: npm run probe -- "Götgatan 50, Stockholm"
// Kontrollerar varje datakälla separat och skriver ut vad som faktiskt kommer tillbaka.
const q = process.argv[2] ?? "Götgatan 50, Stockholm";
const UA = "DoldaFel-probe/1.0 (kontakt@doldafel.se)";
const j = async (u, o) => { const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000), ...o }); const text = await r.text(); if (!r.ok) throw new Error(r.status + " " + u + " " + text.slice(0, 300)); try { return JSON.parse(text); } catch { throw new Error("Invalid JSON " + text.slice(0, 1000)); } };
const step = async (n, f) => { try { console.log("\n== " + n); console.log(await f()); } catch (e) { console.log("FEL:", e.message); } };

const [hit] = await j(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=se&addressdetails=1&limit=1&q=${encodeURIComponent(q)}`);
const { lat, lon } = { lat: +hit.lat, lon: +hit.lon };
console.log("Geokodning:", hit.display_name, "| kommun:", hit.address.municipality ?? hit.address.city, "| län:", hit.address.state);

for (const m of ["https://overpass-api.de/api/interpreter", "https://ovp.dresel.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"])
  await step("Overpass " + m, async () => (await j(m, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA }, body: "data=" + encodeURIComponent(`[out:json][timeout:25];nwr["amenity"~"school|pharmacy"](around:1000,${lat},${lon});out center tags;`) })).elements.length + " träffar");

const SGU = "https://api.sgu.se/oppnadata/berggrund50k-250k/ogc/features/v1";
await step("SGU lager", async () => (await j(`${SGU}/collections?f=json`)).collections.map((c) => c.id).join(", "));
await step("SGU geologiska ytor vid punkten (bbox, inte exakt punktanalys)", async () => {
  const id = "geologisk-enhet-yta";
  const f = (await j(`${SGU}/collections/${id}/items?f=json&limit=2&bbox=${lon - 0.0004},${lat - 0.0004},${lon + 0.0004},${lat + 0.0004}`)).features;
  return { lager: id, egenskaper: f?.[0]?.properties };
});

const SCB = "https://api.scb.se/OV0104/v1/doris/sv/ssd/BO/BO0501";
for (const t of ["BO0501C/FastprisBRFRegionAr", "BO0501B/FastprisSHRegionAr"])
  await step("SCB " + t, async () => { const m = await j(`${SCB}/${t}`); return m.variables.map((v) => `${v.code}: ${v.valueTexts.slice(0, 6).join(" | ")}${v.valueTexts.length > 6 ? " …" : ""}`).join("\n"); });

await step("Polisen", async () => (await j("https://polisen.se/api/events?locationname=Stockholm")).length + " händelser");
