import { NextRequest, NextResponse } from "next/server";
import { buildReport } from "../../../lib/taifex/report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/taifex?range=1y（3m | 6m | 1y | 3y），說明見 src/lib/taifex/report.ts */
export async function GET(req: NextRequest) {
  const data = await buildReport(req.nextUrl.searchParams.get("range") ?? "1y");
  return NextResponse.json(data, { headers: { "Cache-Control": "s-maxage=600, stale-while-revalidate=172800" } });
}
