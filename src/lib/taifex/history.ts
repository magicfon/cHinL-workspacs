import type { Report, Signal } from "./report";

/**
 * 每日紀錄的一筆資料。GitHub Actions（.github/workflows/taifex-daily.yml）拿到後
 * 依日期合併進 public/futures/history.json 並提交到 repo，/futures 頁直接讀那個檔。
 */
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
export type DayEntry = { date: string; products: DayProduct[] };

const fin = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 把當天的報表濃縮成一筆紀錄 */
export function toEntry(r: Report): DayEntry {
  return {
    date: r.asOf ?? "",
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
