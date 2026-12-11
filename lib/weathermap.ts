// 気象庁の天気図（地上天気図の実況と24・48時間予想）を探して、表示用の情報にそろえる（サーバー側で実行）
// 画像は気象庁のサーバーから直接表示する。出典：気象庁ホームページ（https://www.jma.go.jp/bosai/weather_map/）

const BASE = "https://www.jma.go.jp/bosai/weather_map/data";
const JST = 9 * 3600 * 1000;

export type Chart = {
  kind: "now" | "ft24" | "ft48";
  url: string;
  /** 天気図が表す日本時間（"2026-12-11T12:00"） */
  validJst: string;
  label: string; // 例: "12/11 12時の実況"
};
export type WeatherCharts = { charts: Chart[] };

type ListJson = { near?: { now?: string[]; ft24?: string[]; ft48?: string[] } };

const stamp = (name: string) => name.match(/_C_010000_(\d{14})_/)?.[1]; // 実況は観測時刻、予想は初期時刻（どちらも UTC）
const toMs = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12));
const jstIso = (ms: number) => new Date(ms + JST).toISOString().slice(0, 16);
const label = (ms: number, suffix: string) => {
  const d = new Date(ms + JST);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}時の${suffix}`;
};

export async function loadWeatherCharts(): Promise<WeatherCharts> {
  try {
    const res = await fetch(`${BASE}/list.json`, { next: { revalidate: 1800 } });
    if (!res.ok) return { charts: [] };
    const list = ((await res.json()) as ListJson).near ?? {};
    const out: Chart[] = [];
    // 実況は3時間ごとに数日分ある。日本時間の12時（練習の時間帯）のものを日ごとに1枚、あわせて最新の1枚
    const now = list.now ?? [];
    for (const name of now) {
      const s = stamp(name);
      if (!s) continue;
      const ms = toMs(s);
      const latest = name === now[now.length - 1];
      if (latest || new Date(ms + JST).getUTCHours() === 12)
        out.push({ kind: "now", url: `${BASE}/png/${name}`, validJst: jstIso(ms), label: label(ms, "実況") });
    }
    for (const [kind, hours] of [["ft24", 24], ["ft48", 48]] as const) {
      const name = list[kind]?.[0];
      const s = name && stamp(name);
      if (!name || !s) continue;
      const ms = toMs(s) + hours * 3600e3;
      out.push({ kind, url: `${BASE}/png/${name}`, validJst: jstIso(ms), label: label(ms, `予想（${hours}時間先）`) });
    }
    return { charts: out };
  } catch {
    return { charts: [] };
  }
}

/** 選んだ日（"2026-12-11"）に合う天気図。その日の12時の実況 → 予想 → 最新の実況 の順 */
export function pickChart(charts: Chart[], day: string): Chart | undefined {
  const same = charts.filter((c) => c.validJst.startsWith(day));
  return same.find((c) => c.kind === "now" && c.validJst.endsWith("T12:00")) ?? same.find((c) => c.kind !== "now") ?? same[0] ?? charts.filter((c) => c.kind === "now").at(-1);
}
