// Supabase に貯めた予報・観測を読み、画面用の形にそろえる（サーバー側で実行）

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

// DB の地点 ID → 画面側のモデル名
const POINT_TO_MODEL: Record<string, string> = {
  msm_w: "msm",
  msm_e: "msm_e",
  ecmwf: "ecmwf",
  icon: "icon",
};
const MODELS = ["msm", "msm_e", "ecmwf", "icon"] as const;
const FIRST_HOUR = 6;
const LAST_HOUR = 18;
const JST = 9 * 3600 * 1000;

type Row = {
  point_id: string;
  valid_time: string;
  wind_dir: number | null;
  wind_speed: number | null;
  wind_gust: number | null;
  pressure_msl: number | null;
  weather_code: number | null;
  cloud_cover: number | null;
  temperature: number | null;
  precip: number | null;
  humidity: number | null;
  cloud_low: number | null;
  cloud_mid: number | null;
  cloud_high: number | null;
  radiation: number | null;
  w925_spd: number | null;
  w925_dir: number | null;
  w850_spd: number | null;
  w850_dir: number | null;
  t850: number | null;
  fetched_at: string;
};
type ObsRow = { obs_time: string; wind_dir: number | null; wind_speed: number | null };

export type ModelSeries = { dir: number[]; spd: number[]; gust: (number | null)[] };
/** 6〜18時の1時間ごと。MSM 2地点の平均（気圧・気温・雲量・降水量・湿度）と、周辺4点の気圧 */
export type Extra = {
  pressure: number[]; // hPa
  temp: number[]; // ℃
  cloud: number[]; // %
  precip: number[]; // mm/h
  humidity: number[]; // %
  cloudLow: number[]; // 低い雲 %
  cloudMid: number[]; // 中くらいの雲 %
  cloudHigh: number[]; // 高い雲 %
  radiation: number[]; // 日射量 W/m2
  w925: { spd: number[]; dir: number[] }; // 約760m の風
  w850: { spd: number[]; dir: number[] }; // 約1500m の風
  t850: number[]; // 約1500m の気温 ℃
  reg?: { n: number[]; s: number[]; e: number[]; w: number[] }; // 約200km 北・南・東・西の気圧
};
export type DayForecast = Record<(typeof MODELS)[number], ModelSeries> & { wx: number[]; ext: Extra };
export type Forecast = { fetched: string; today: string; days: Record<string, DayForecast> };
export type Observation = { time: string; dir: number | null; speed: number };

const PAGE = 1000; // Supabase は1回に最大1000行までなので、ページに分けて読む

export async function rest<T>(path: string): Promise<T[]> {
  if (!URL_ || !KEY) throw new Error("SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY が設定されていません");
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const res = await fetch(`${URL_}/rest/v1/${path}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + PAGE - 1}`, "Range-Unit": "items" },
      next: { revalidate: 600 },
    });
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    const rows = (await res.json()) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

export const jstDate = (ms: number) => new Date(ms + JST).toISOString().slice(0, 10);
const jstHour = (ms: number) => new Date(ms + JST).getUTCHours();
const fmtJst = (ms: number) => {
  const d = new Date(ms + JST);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

const REGION = { reg_n: "n", reg_s: "s", reg_e: "e", reg_w: "w" } as const;
const FORECAST_DAYS = 4; // MSM は約3日半先まで。そろっていない日は使わない

export async function loadForecast(now = Date.now()): Promise<Forecast> {
  const today = jstDate(now);
  const start = Date.parse(`${today}T00:00:00+09:00`);
  const from = new Date(start).toISOString();
  const to = new Date(start + FORECAST_DAYS * 86400e3).toISOString();
  const rows = await rest<Row>(
    `forecast_latest?select=point_id,valid_time,wind_dir,wind_speed,wind_gust,pressure_msl,weather_code,cloud_cover,temperature,precip,humidity,cloud_low,cloud_mid,cloud_high,radiation,w925_spd,w925_dir,w850_spd,w850_dir,t850,fetched_at` +
      `&valid_time=gte.${from}&valid_time=lt.${to}&order=valid_time,point_id`,
  );

  const n = LAST_HOUR - FIRST_HOUR + 1;
  const blank = (): number[] => Array(n).fill(NaN);
  type Acc = { msm: Row[][]; reg: Record<"n" | "s" | "e" | "w", number[]> };
  const days: Record<string, DayForecast> = {};
  const acc: Record<string, Acc> = {};
  let fetched = 0;
  for (const r of rows) {
    const t = Date.parse(r.valid_time);
    const h = jstHour(t);
    if (h < FIRST_HOUR || h > LAST_HOUR) continue;
    const day = jstDate(t);
    const i = h - FIRST_HOUR;
    const a = (acc[day] ??= { msm: Array.from({ length: n }, () => []), reg: { n: blank(), s: blank(), e: blank(), w: blank() } });
    const reg = REGION[r.point_id as keyof typeof REGION];
    if (reg) {
      if (r.pressure_msl != null) a.reg[reg][i] = r.pressure_msl;
      continue;
    }
    const model = POINT_TO_MODEL[r.point_id] as (typeof MODELS)[number] | undefined;
    if (!model) continue;
    // 予報の範囲の外（MSM は約3日半先まで）は値が空。0 として扱わず読み飛ばし、そろっていない日は使わない
    if (r.wind_dir == null || r.wind_speed == null) continue;
    const empty = (): ModelSeries => ({ dir: [], spd: [], gust: [] });
    const ext: Extra = {
      pressure: blank(), temp: blank(), cloud: blank(), precip: blank(), humidity: blank(),
      cloudLow: blank(), cloudMid: blank(), cloudHigh: blank(), radiation: blank(),
      w925: { spd: blank(), dir: blank() }, w850: { spd: blank(), dir: blank() }, t850: blank(),
    };
    const d = (days[day] ??= { msm: empty(), msm_e: empty(), ecmwf: empty(), icon: empty(), wx: [], ext });
    d[model].dir[i] = r.wind_dir;
    d[model].spd[i] = r.wind_speed;
    d[model].gust[i] = r.wind_gust;
    if (model === "msm") d.wx[i] = r.weather_code ?? 0;
    if (model === "msm" || model === "msm_e") a.msm[i].push(r);
    fetched = Math.max(fetched, Date.parse(r.fetched_at));
  }

  const mean = (vals: (number | null)[]) => {
    const v = vals.filter((x): x is number => x != null);
    return v.length ? v.reduce((p, q) => p + q, 0) / v.length : NaN;
  };
  // 風向の平均は、350°と10°が180°にならないようベクトルで
  const circ = (vals: (number | null)[]) => {
    const v = vals.filter((x): x is number => x != null);
    if (!v.length) return NaN;
    const x = v.reduce((p, q) => p + Math.cos((q * Math.PI) / 180), 0);
    const y = v.reduce((p, q) => p + Math.sin((q * Math.PI) / 180), 0);
    return (((Math.atan2(y, x) * 180) / Math.PI) % 360 + 360) % 360;
  };
  for (const [day, d] of Object.entries(days)) {
    // 6〜18時がすべてそろっている日だけ使う
    const complete = MODELS.every((m) => d[m].dir.filter((v) => v !== undefined).length === n);
    if (!complete) {
      delete days[day];
      continue;
    }
    const a = acc[day];
    d.ext = {
      pressure: a.msm.map((rs) => mean(rs.map((r) => r.pressure_msl))),
      temp: a.msm.map((rs) => mean(rs.map((r) => r.temperature))),
      cloud: a.msm.map((rs) => mean(rs.map((r) => r.cloud_cover))),
      precip: a.msm.map((rs) => mean(rs.map((r) => r.precip))),
      humidity: a.msm.map((rs) => mean(rs.map((r) => r.humidity))),
      cloudLow: a.msm.map((rs) => mean(rs.map((r) => r.cloud_low))),
      cloudMid: a.msm.map((rs) => mean(rs.map((r) => r.cloud_mid))),
      cloudHigh: a.msm.map((rs) => mean(rs.map((r) => r.cloud_high))),
      radiation: a.msm.map((rs) => mean(rs.map((r) => r.radiation))),
      w925: { spd: a.msm.map((rs) => mean(rs.map((r) => r.w925_spd))), dir: a.msm.map((rs) => circ(rs.map((r) => r.w925_dir))) },
      w850: { spd: a.msm.map((rs) => mean(rs.map((r) => r.w850_spd))), dir: a.msm.map((rs) => circ(rs.map((r) => r.w850_dir))) },
      t850: a.msm.map((rs) => mean(rs.map((r) => r.t850))),
    };
    if (Object.values(a.reg).every((arr) => arr.every((v) => !Number.isNaN(v)))) d.ext.reg = a.reg;
  }
  return { fetched: fmtJst(fetched || now), today, days };
}

export async function loadLatestObservation(): Promise<Observation | null> {
  const rows = await rest<ObsRow>(
    "observation?select=obs_time,wind_dir,wind_speed&station=eq.RJFU&order=obs_time.desc&limit=1",
  );
  const r = rows[0];
  if (!r || r.wind_speed == null) return null;
  const t = Date.parse(r.obs_time);
  return { time: fmtJst(t).split(" ")[1], dir: r.wind_dir, speed: r.wind_speed };
}
