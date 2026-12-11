import { NextResponse } from "next/server";
import { buildReport, reportCSV } from "@/lib/report";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim();
  const format = url.searchParams.get("format") ?? "json";
  if (!query || query.length > 500 || !["json", "csv"].includes(format)) return NextResponse.json({ error: "Ange en adress (max 500 tecken) och format json eller csv." }, { status: 400 });
  const report = await buildReport(query);
  if (!report) return NextResponse.json({ error: "Adressen hittades inte." }, { status: 404 });
  return new Response(format === "csv" ? reportCSV(report) : JSON.stringify(report, null, 2), {
    headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="omradesrapport.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
