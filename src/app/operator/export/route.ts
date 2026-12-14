import { getDb } from "@/db/client";
import { usageCsv } from "@/lib/metrics";
import { istDayKey } from "@/lib/time";

export const dynamic = "force-dynamic";

// Guarded by middleware like every /operator path.
export async function GET() {
  const csv = await usageCsv(getDb());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="connectx-usage-${istDayKey(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
