import { get, put } from "@vercel/blob";
import type { Report, Signal } from "./report";

/**
 * 每日紀錄存在 Vercel Blob 的 futures/history.json（一個檔，依日期排序）。
 * 需要在 Vercel 專案的 Storage 建一個 Blob store 並連到這個專案（會自動加上 BLOB_READ_WRITE_TOKEN）。
 */
const PATH = "futures/history.json";

export type DayProduct = {
  id: string;
  name: string;
  core: boolean;
  /** 外資當日淨買賣（口） */
  tradeNet: number;
  longOI: number;
  shortOI: number;
  /** 外資淨未平倉（口）與契約金額（千元） */
  netOI: number;
  netOIAmt: number;
  d1: number | null;
  d5: number | null;
  d20: number | null;
  /** 近一年百分位 0–1 */
  pct: number | null;
  short: Signal["label"] | null;
  mid: Signal["label"] | null;
  long: Signal["label"] | null;
  /** 前十大特定法人淨部位、全市場未平倉（大額交易人） */
  inst10Net: number | null;
  marketOI: number | null;
  /** 對照指數最近一筆收盤 [日期, 收盤] */
  indexClose: [string, number] | null;
};
export type DayEntry = { date: string; savedAt: string; notified: boolean; products: DayProduct[] };
export type History = { updatedAt: string; days: DayEntry[] };

export const blobReady = () => !!process.env.BLOB_READ_WRITE_TOKEN;

const fin = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 把當天的報表濃縮成一筆紀錄 */
export function toEntry(r: Report): DayEntry {
  return {
    date: r.asOf ?? "",
    savedAt: new Date().toISOString(),
    notified: false,
    products: r.products.map((p) => {
      const last = p.foreign[p.foreign.length - 1];
      const st = p.signal?.stats;
      const lt = p.largeTraders[p.largeTraders.length - 1];
      const ix = p.indexClose[p.indexClose.length - 1];
      return {
        id: p.id,
        name: p.name,
        core: p.core,
        tradeNet: last?.[1] ?? 0,
        longOI: last?.[3] ?? 0,
        shortOI: last?.[4] ?? 0,
        netOI: last?.[5] ?? 0,
        netOIAmt: last?.[6] ?? 0,
        d1: fin(st?.d1),
        d5: fin(st?.d5),
        d20: fin(st?.d20),
        pct: fin(st?.pct),
        short: p.signal?.short.label ?? null,
        mid: p.signal?.mid.label ?? null,
        long: p.signal?.long.label ?? null,
        inst10Net: lt && lt.date === r.asOf ? lt.inst10Buy - lt.inst10Sell : null,
        marketOI: lt && lt.date === r.asOf ? lt.oi : null,
        indexClose: ix ?? null,
      };
    }),
  };
}

// 使用者建 Blob store 時可能選 Private 或 Public，兩種都試
async function readWith(access: "private" | "public"): Promise<History | null> {
  const res = await get(PATH, { access, useCache: false });
  if (!res || res.statusCode !== 200) return null;
  return JSON.parse(await new Response(res.stream).text()) as History;
}
let storeAccess: "private" | "public" | null = null;

export async function readHistory(): Promise<History> {
  const empty: History = { updatedAt: "", days: [] };
  if (!blobReady()) return empty;
  for (const a of storeAccess ? [storeAccess] : (["private", "public"] as const)) {
    try {
      const h = await readWith(a);
      storeAccess = a;
      return h ?? empty;
    } catch {
      /* 換另一種 access 再試 */
    }
  }
  return empty;
}

export async function writeHistory(h: History) {
  h.updatedAt = new Date().toISOString();
  const body = JSON.stringify(h);
  const opts = { addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 };
  for (const a of storeAccess ? [storeAccess] : (["private", "public"] as const)) {
    try {
      await put(PATH, body, { ...opts, access: a });
      storeAccess = a;
      return;
    } catch (e) {
      if (storeAccess) throw e;
    }
  }
  throw new Error("寫入 Vercel Blob 失敗");
}

/** 新增或取代同一天的紀錄，保留原本的 notified 狀態 */
export function upsert(h: History, e: DayEntry): DayEntry | undefined {
  const i = h.days.findIndex((d) => d.date === e.date);
  const prev = i >= 0 ? h.days[i] : undefined;
  if (prev) h.days[i] = { ...e, notified: prev.notified };
  else h.days.push(e);
  h.days.sort((a, b) => a.date.localeCompare(b.date));
  return prev;
}
