// 気象庁のリアルタイム情報：雨雲レーダー（降水ナウキャスト）・ひまわり・警報／注意報（サーバー側）
// 画像は気象庁のサーバーから直接表示する。出典：気象庁ホームページ（https://www.jma.go.jp/bosai/）
const JMA = "https://www.jma.go.jp/bosai";
const JST = 9 * 3600 * 1000;

export type Frame = { base: string; valid: string; label: string; kind: "past" | "forecast" };
export type WarningItem = { name: string; status: string; sailing: boolean };
export type AreaWarnings = { area: string; items: WarningItem[] };
export type Realtime = { radar: Frame[]; sat: Frame[]; warnings: AreaWarnings[]; reportedAt: string | null; fetched: string };

type Target = { basetime: string; validtime: string };

const toMs = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12));
const hm = (s: string) => {
  const d = new Date(toMs(s) + JST);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

async function json<T>(url: string, revalidate: number): Promise<T | null> {
  try {
    const r = await fetch(url, { next: { revalidate } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

// 警報・注意報のコード（気象庁）。航行に関係するものに sailing を付ける
const WARN: Record<string, [string, boolean]> = {
  "02": ["暴風雪警報", true], "03": ["大雨警報", false], "04": ["洪水警報", false], "05": ["暴風警報", true], "06": ["大雪警報", false],
  "07": ["波浪警報", true], "08": ["高潮警報", false], "10": ["大雨注意報", false], "12": ["大雪注意報", false], "13": ["風雪注意報", true],
  "14": ["雷注意報", true], "15": ["強風注意報", true], "16": ["波浪注意報", true], "17": ["融雪注意報", false], "18": ["洪水注意報", false],
  "19": ["高潮注意報", false], "20": ["濃霧注意報", true], "21": ["乾燥注意報", false], "22": ["なだれ注意報", false], "23": ["低温注意報", false],
  "24": ["霜注意報", false], "25": ["着氷注意報", false], "26": ["着雪注意報", false], "27": ["その他の注意報", false],
  "32": ["暴風雪特別警報", true], "33": ["大雨特別警報", false], "35": ["暴風特別警報", true], "36": ["大雪特別警報", false], "37": ["波浪特別警報", true], "38": ["高潮特別警報", false],
};
// 練習エリアの周りの市町（長崎県の警報・注意報の発表単位）
const AREAS: Record<string, string> = { "4230800": "時津町", "4230700": "長与町", "4220500": "大村市", "4220100": "長崎市" };

type WarningJson = { reportDatetime?: string; areaTypes?: { areas: { code: string; warnings?: { code?: string; status?: string }[] }[] }[] };

export async function loadRealtime(): Promise<Realtime> {
  const [n1, n2, sat, warn] = await Promise.all([
    json<Target[]>(`${JMA}/jmatile/data/nowc/targetTimes_N1.json`, 60),
    json<Target[]>(`${JMA}/jmatile/data/nowc/targetTimes_N2.json`, 60),
    json<Target[]>(`${JMA}/himawari/data/satimg/targetTimes_jp.json`, 120),
    json<WarningJson>(`${JMA}/warning/data/warning/420000.json`, 300),
  ]);

  // 雨雲：過去の実況（約1時間、5分おき）と、これからの予測（約1時間先まで）
  const radar: Frame[] = [];
  const past = [...(n1 ?? [])].sort((a, b) => a.validtime.localeCompare(b.validtime)).slice(-13);
  for (const f of past) radar.push({ base: f.basetime, valid: f.validtime, label: `${hm(f.validtime)} 実況`, kind: "past" });
  const latest = past.at(-1);
  const fc = [...(n2 ?? [])].sort((a, b) => a.validtime.localeCompare(b.validtime));
  for (const f of fc) {
    const mins = latest ? Math.round((toMs(f.validtime) - toMs(latest.validtime)) / 60000) : 0;
    if (mins > 0 && mins % 10 === 0) radar.push({ base: f.basetime, valid: f.validtime, label: `${hm(f.validtime)} 予測（+${mins}分）`, kind: "forecast" });
  }

  // 衛星：直近約2時間（10分おき）
  const satFrames: Frame[] = [...(sat ?? [])]
    .sort((a, b) => a.validtime.localeCompare(b.validtime))
    .slice(-13)
    .map((f) => ({ base: f.basetime, valid: f.validtime, label: `${hm(f.validtime)}`, kind: "past" as const }));

  const warnings: AreaWarnings[] = [];
  for (const at of warn?.areaTypes ?? [])
    for (const ar of at.areas) {
      const name = AREAS[ar.code];
      if (!name) continue;
      const items: WarningItem[] = [];
      for (const w of ar.warnings ?? []) {
        if (!w.code || !WARN[w.code]) continue;
        if (w.status === "解除" || (w.status ?? "").includes("なし")) continue;
        items.push({ name: WARN[w.code][0], status: w.status ?? "", sailing: WARN[w.code][1] });
      }
      warnings.push({ area: name, items });
    }
  const order = Object.values(AREAS);
  warnings.sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area));
  return { radar, sat: satFrames, warnings, reportedAt: warn?.reportDatetime ?? null, fetched: new Date(Date.now() + JST).toISOString().slice(11, 16) };
}
