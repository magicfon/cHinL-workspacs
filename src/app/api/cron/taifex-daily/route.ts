import { NextRequest, NextResponse } from "next/server";
import { buildReport, taipeiToday } from "../../../../lib/taifex/report";
import { blobReady, readHistory, toEntry, upsert, writeHistory } from "../../../../lib/taifex/history";
import { channels, compose, send } from "../../../../lib/taifex/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 每日收盤後排程（vercel.json crons，台北時間週一到週五 16、18、21 點各試一次）：
 * 1. 直接向期交所抓最新資料（不用快取）
 * 2. 當天資料還沒公布（或休市）就略過，等下一次排程
 * 3. 把當天外資部位與短中長線訊號存進 Vercel Blob 的 futures/history.json
 * 4. 當天第一次存到資料時推播（ntfy／Telegram），之後的排程不重複推
 *
 * 手動觸發：/api/cron/taifex-daily?key=<CRON_SECRET>（有設 CRON_SECRET 時必帶）
 *   &force=1 不管日期與是否推過，重存並重推一次（需設 CRON_SECRET）
 *   &dry=1   只回傳會推的內容，不存不推
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}` && q.get("key") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // 沒設 CRON_SECRET 時不開放 force，避免被人重複觸發推播
  const force = q.get("force") === "1" && !!secret;
  const dry = q.get("dry") === "1";
  const site = (process.env.SITE_URL || "https://chinl-workspace.vercel.app").replace(/\/$/, "");

  const today = taipeiToday();
  const report = await buildReport("3m", { fresh: true });
  if (!report.asOf) return NextResponse.json({ status: "error", errors: report.errors }, { status: 502 });
  if (report.asOf !== today && !force && !dry) {
    return NextResponse.json({ status: "not-published-yet", today, asOf: report.asOf, errors: report.errors });
  }

  const entry = toEntry(report);
  const history = await readHistory();
  const prev = [...history.days].reverse().find((d) => d.date < entry.date);
  const msg = compose(entry, prev, site);
  if (dry) return NextResponse.json({ status: "dry-run", blob: blobReady(), channels: channels(), entry, message: msg });

  const existing = upsert(history, entry);
  const cur = history.days.find((d) => d.date === entry.date)!;
  let sent: Record<string, string> = {};
  if (!existing?.notified || force) {
    sent = await send(msg, site);
    if (Object.values(sent).some((v) => v === "ok")) cur.notified = true;
  }
  let saved = false;
  if (blobReady()) {
    await writeHistory(history);
    saved = true;
  }
  return NextResponse.json({
    status: "ok",
    date: entry.date,
    saved,
    days: history.days.length,
    notified: cur.notified,
    sent,
    channels: channels(),
    errors: report.errors,
  });
}
