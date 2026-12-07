import type { DayEntry, DayProduct } from "./history";

/**
 * 推播管道（環境變數有設才會送）：
 * - ntfy：NTFY_TOPIC（必填，自己取一個不好猜的名字）、NTFY_SERVER（選填，預設 https://ntfy.sh）、NTFY_TOKEN（選填，私有主題用）
 * - Telegram：TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID
 */
export function channels() {
  const c: string[] = [];
  if (process.env.NTFY_TOPIC) c.push("ntfy");
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) c.push("telegram");
  return c;
}

const sg = (v: number | null) => (v == null ? "–" : (v > 0 ? "+" : "") + Math.round(v).toLocaleString("en-US"));
const turn = (a: string | null | undefined, b: string | null) => (a && b && a !== b ? `（${a}→${b}）` : "");

function line(p: DayProduct, prev?: DayProduct) {
  const flips = [
    prev && prev.short !== p.short ? "短" : "",
    prev && prev.mid !== p.mid ? "中" : "",
    prev && prev.long !== p.long ? "長" : "",
  ].filter(Boolean);
  return [
    `【${p.name} ${p.id}】${flips.length ? "⚠ 訊號轉向" : ""}`,
    `外資淨未平倉 ${sg(p.netOI)} 口（較前日 ${sg(p.d1)}，5日 ${sg(p.d5)}，20日 ${sg(p.d20)}）`,
    `今日淨買賣 ${sg(p.tradeNet)} 口${p.pct != null ? `，一年百分位 ${Math.round(p.pct * 100)}` : ""}`,
    `短線 ${p.short ?? "–"}${turn(prev?.short, p.short)}｜中線 ${p.mid ?? "–"}${turn(prev?.mid, p.mid)}｜長線 ${p.long ?? "–"}${turn(prev?.long, p.long)}`,
  ].join("\n");
}

export function compose(e: DayEntry, prev: DayEntry | undefined, siteUrl: string) {
  const core = e.products.filter((p) => p.core);
  const pm = new Map(prev?.products.map((p) => [p.id, p]) ?? []);
  const anyFlip = core.some((p) => {
    const q = pm.get(p.id);
    return q && (q.short !== p.short || q.mid !== p.mid || q.long !== p.long);
  });
  const others = e.products
    .filter((p) => !p.core)
    .map((p) => `${p.name} ${sg(p.netOI)}（${sg(p.d1)}）`)
    .join("；");
  const title = `外資期貨動向 ${e.date}${anyFlip ? "｜訊號轉向" : ""}`;
  const body = [...core.map((p) => line(p, pm.get(p.id))), others ? `其他：${others}` : "", `${siteUrl}/futures`].filter(Boolean).join("\n\n");
  return { title, body, urgent: anyFlip };
}

export async function send(msg: { title: string; body: string; urgent: boolean }, siteUrl: string) {
  const results: Record<string, string> = {};
  const jobs: Promise<void>[] = [];
  if (process.env.NTFY_TOPIC) {
    const server = (process.env.NTFY_SERVER || "https://ntfy.sh").replace(/\/$/, "");
    jobs.push(
      fetch(server, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.NTFY_TOKEN ? { Authorization: `Bearer ${process.env.NTFY_TOKEN}` } : {}),
        },
        body: JSON.stringify({
          topic: process.env.NTFY_TOPIC,
          title: msg.title,
          message: msg.body,
          priority: msg.urgent ? 4 : 3,
          tags: ["chart_with_upwards_trend"],
          click: `${siteUrl}/futures`,
        }),
      }).then(async (r) => void (results.ntfy = r.ok ? "ok" : `HTTP ${r.status} ${(await r.text()).slice(0, 120)}`), (e) => void (results.ntfy = String(e)))
    );
  }
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    jobs.push(
      fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: `${msg.title}\n\n${msg.body}`, disable_web_page_preview: true }),
      }).then(async (r) => void (results.telegram = r.ok ? "ok" : `HTTP ${r.status} ${(await r.text()).slice(0, 120)}`), (e) => void (results.telegram = String(e)))
    );
  }
  await Promise.all(jobs);
  return results;
}
