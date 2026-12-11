const args = process.argv.slice(2);
const links = args.includes("--links");
const urls = args.filter((arg) => !arg.startsWith("--"));
const results = await Promise.allSettled(urls.map(async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  const body = await response.text();
  let display = response.headers.get("content-type")?.includes("text/html")
    ? body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
    : body;
  if (links) display = [...body.matchAll(/(?:href|src)=["']?([^\s"'<>]+)/gi)].map((match) => match[1]).filter((href) => !/\.(css|png|svg|ico)|^#/.test(href)).join("\n");
  if (args.includes("--urls")) display = [...new Set(body.match(/https?:[^\s"'<>`\\]+/g) ?? [])].filter((url) => /sgi|msb|wms|rest|openstreetmap/.test(url)).join("\n");
  const matchArg = args.find((arg) => arg.startsWith("--match="));
  if (matchArg) {
    const expression = new RegExp(matchArg.slice(8), "gi");
    display = [...body.matchAll(expression)].slice(0, 40).map((match) => body.slice(Math.max(0, match.index - 180), match.index + 350)).join("\n");
  }
  if (args.includes("--summary") && body.startsWith("{")) {
    const data = JSON.parse(body);
    display = JSON.stringify({ ...data, serviceDescription: undefined, description: undefined, copyrightText: undefined, layers: data.layers?.map(({ id, name, type, parentLayerId }) => ({ id, name, type, parentLayerId })), collections: data.collections?.map(({ id, title }) => ({ id, title })) });
  }
  if (!links && body.startsWith("{") && body.includes('"variables"')) {
    const meta = JSON.parse(body);
    display = JSON.stringify({ title: meta.title, variables: meta.variables.map((variable) => ({ ...variable, values: variable.code === "Region" ? variable.values.slice(0, 5) : variable.values, valueTexts: variable.code === "Region" ? variable.valueTexts.slice(0, 5) : variable.valueTexts })) });
  }
  return { url, status: response.status, body: display.slice(0, 22000) };
}));
for (const result of results) console.log(JSON.stringify(result.status === "fulfilled" ? result.value : { error: String(result.reason) }));
