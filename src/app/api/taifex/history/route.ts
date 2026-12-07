import { NextResponse } from "next/server";
import { blobReady, readHistory } from "../../../../lib/taifex/history";

export const dynamic = "force-dynamic";

/** GET /api/taifex/history：每日收盤後排程存下的外資期貨紀錄 */
export async function GET() {
  const h = await readHistory();
  return NextResponse.json({ enabled: blobReady(), ...h }, { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } });
}
