import { NextResponse } from "next/server";
import { buildReport, taipeiToday } from "../../../../lib/taifex/report";
import { toEntry } from "../../../../lib/taifex/history";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 給 GitHub Actions 呼叫：直接向期交所抓最新資料（不用快取），回傳當天的一筆紀錄。
 * 期交所 13:45 收盤商品（費半 SXF、那指 UNF、臺指 TXF…）的三大法人未平倉約下午 3 點後公布。
 * status：ready（當天資料已公布，entry 可存）／not-published-yet（還沒公布或休市）
 * 只讀公開資料、不寫入任何東西，所以 middleware 放行、不需登入。
 */
export async function GET() {
  const today = taipeiToday();
  const report = await buildReport("3m", { fresh: true });
  if (!report.asOf) return NextResponse.json({ status: "error", errors: report.errors }, { status: 502 });
  const entry = toEntry(report);
  return NextResponse.json(
    { status: report.asOf === today ? "ready" : "not-published-yet", today, asOf: report.asOf, entry, errors: report.errors },
    { headers: { "Cache-Control": "no-store" } }
  );
}
