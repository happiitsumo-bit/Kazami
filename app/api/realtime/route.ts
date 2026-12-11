import { loadRealtime } from "@/lib/realtime";

// 気象庁の雨雲レーダー・衛星・警報の一覧（画面が2分ごとに読み直す）
export const dynamic = "force-dynamic";

export async function GET() {
  const data = await loadRealtime();
  return Response.json(data, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
