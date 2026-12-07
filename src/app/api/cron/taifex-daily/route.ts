import { NextRequest, NextResponse } from "next/server";
import { buildReport, taipeiToday } from "../../../../lib/taifex/report";
import { blobReady, readHistory, toEntry, upsert, writeHistory } from "../../../../lib/taifex/history";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 每日收盤後抓取並存檔。期交所公布時間：13:45 收盤商品（費半 SXF、那指 UNF、臺指 TXF…）
 * 的三大法人未平倉約下午 3 點後公布。
 * 呼叫者：
 * - GitHub Actions（.github/workflows/taifex-daily.yml）：台北 14:45 起每 2 分鐘問一次，拿到當天資料就停
 * - Vercel Cron（vercel.json）：台北 17 點備援一次，順便補上較晚公布的大額交易人資料
 *
 * 需帶 Authorization: Bearer <CRON_SECRET>（Vercel Cron 會自動帶）或 ?key=<CRON_SECRET>。
 * 回應 status：saved（當天資料已存）／not-published-yet（還沒公布或休市）
 *   ?dry=1 只回傳會存的內容，不寫入
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}` && q.get("key") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const dry = q.get("dry") === "1";

  const today = taipeiToday();
  const report = await buildReport("3m", { fresh: true });
  if (!report.asOf) return NextResponse.json({ status: "error", errors: report.errors }, { status: 502 });

  const entry = toEntry(report);
  if (dry) return NextResponse.json({ status: "dry-run", today, blob: blobReady(), entry, errors: report.errors });
  if (report.asOf !== today) {
    return NextResponse.json({ status: "not-published-yet", today, asOf: report.asOf, errors: report.errors });
  }
  if (!blobReady()) return NextResponse.json({ status: "error", error: "BLOB_READ_WRITE_TOKEN not set" }, { status: 503 });

  const history = await readHistory();
  const existed = !!upsert(history, entry);
  await writeHistory(history);
  return NextResponse.json({ status: "saved", date: entry.date, updated: existed, days: history.days.length, errors: report.errors });
}
