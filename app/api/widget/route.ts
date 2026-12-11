import { loadForecast } from "@/lib/forecast";
import { loadVerification } from "@/lib/verify";
import { buildWidget, parseWeekdays } from "@/lib/practice";

// 練習日の予測（ウィジェット用）。例: /api/widget?days=sat,sun   /api/widget?date=2026-12-13
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const weekdays = parseWeekdays(q.get("days") ?? process.env.PRACTICE_DAYS);
  const date = q.get("date");
  try {
    const fc = await loadForecast();
    const verification = await loadVerification().catch(() => null);
    const data = buildWidget(fc, { weekdays, verification, date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined });
    return Response.json(data, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600", "Access-Control-Allow-Origin": "*" },
    });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "error" }, { status: 502 });
  }
}
