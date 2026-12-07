import { judge, type Report, type Signal } from "./report";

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

/** 把報表濃縮成某一天的紀錄（date 省略＝最新一天）；過去的日子用截至當天的資料重算訊號 */
export function toEntry(r: Report, date?: string): DayEntry {
  const d = date ?? r.asOf ?? "";
  return {
    date: d,
    products: r.products.map((p) => {
      const rows = p.foreign.filter((x) => x[0] <= d);
      const lts = p.largeTraders.filter((x) => x.date <= d);
      const sig = date ? judge(rows, lts.length ? lts : undefined) : p.signal;
      const last = rows[rows.length - 1];
      const onDay = last && last[0] === d;
      const st = sig?.stats;
      const lt = lts[lts.length - 1];
      const ixs = p.indexClose.filter((x) => x[0] <= d);
      return {
        id: p.id,
        name: p.name,
        core: p.core,
        tradeNet: onDay ? last[1] : 0,
        longOI: last?.[3] ?? 0,
        shortOI: last?.[4] ?? 0,
        netOI: last?.[5] ?? 0,
        netOIAmt: last?.[6] ?? 0,
        d1: fin(st?.d1),
        d5: fin(st?.d5),
        d20: fin(st?.d20),
        pct: fin(st?.pct),
        short: sig?.short.label ?? null,
        mid: sig?.mid.label ?? null,
        long: sig?.long.label ?? null,
        inst10Net: lt && lt.date === d ? lt.inst10Buy - lt.inst10Sell : null,
        marketOI: lt && lt.date === d ? lt.oi : null,
        indexClose: ixs[ixs.length - 1] ?? null,
      };
    }),
  };
}

/** 回補：最近 n 個交易日各一筆（用約 2 年資料，確保最早那天也有完整一年可算百分位） */
export function backfillEntries(r: Report, n: number): DayEntry[] {
  const dates = new Set<string>();
  for (const p of r.products) if (p.core) for (const x of p.foreign) dates.add(x[0]);
  return [...dates].sort().slice(-n).map((d) => toEntry(r, d));
}
