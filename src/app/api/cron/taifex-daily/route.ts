import { NextRequest, NextResponse } from "next/server";
import { buildReport, taipeiToday } from "../../../../lib/taifex/report";
import { backfillEntries, toEntry } from "../../../../lib/taifex/history";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 給 GitHub Actions 呼叫：直接向期交所抓最新資料（不用快取），回傳當天的一筆紀錄。
 * 期交所 13:45 收盤商品（費半 SXF、那指 UNF、臺指 TXF…）的三大法人未平倉約下午 3 點後公布。
 * status：ready（當天資料已公布，entry 可存）／not-published-yet（還沒公布或休市）
 * ?backfill=250：回傳最近 250 個交易日各一筆（用截至當天的資料重算訊號），給 workflow 回補歷史
 * 只讀公開資料、不寫入任何東西，所以 middleware 放行、不需登入。
 */
export async function GET(req: NextRequest) {
  const today = taipeiToday();
  const bf = Math.min(750, Math.max(0, parseInt(req.nextUrl.searchParams.get("backfill") ?? "0", 10) || 0));
  if (bf) {
    const r = await buildReport("3y", { fresh: true });
    if (!r.asOf) return NextResponse.json({ status: "error", errors: r.errors }, { status: 502 });
    return NextResponse.json({ status: "backfill", asOf: r.asOf, entries: backfillEntries(r, bf), errors: r.errors }, { headers: { "Cache-Control": "no-store" } });
  }
  const report = await buildReport("3m", { fresh: true });
  if (!report.asOf) return NextResponse.json({ status: "error", errors: report.errors }, { status: 502 });
  const entry = toEntry(report);
  return NextResponse.json(
    { status: report.asOf === today ? "ready" : "not-published-yet", today, asOf: report.asOf, entry, errors: report.errors },
    { headers: { "Cache-Control": "no-store" } }
  );
}
