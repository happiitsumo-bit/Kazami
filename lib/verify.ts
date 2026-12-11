// 前日の予報の答え合わせ：前日18時の予報と、長崎空港のアメダスを比べ、どう外れたか・考えられる原因・今後の見方を文章にする（サーバー側）。
// 比べているのは練習エリアの約9km東の観測なので、「場所の違い」による差も含まれる。
import { jstDate, rest } from "./forecast";
import { angDiff, circMean, jpDir, norm } from "./wind";

type VRow = { day: string; hour: number; model: string; f_dir: number | null; f_spd: number | null; o_dir: number | null; o_spd: number | null; n_obs: number };
type ObsRow = { station: string; obs_time: string; wind_dir: number | null; wind_speed: number | null };

const PRACTICE = [10, 11, 12, 13, 14, 15];
const DIR_MIN_SPEED = 2; // これ未満の風は、風向が定まらないので風向の誤差に使わない
const STATION_NAMES: Record<string, string> = { AMD84371: "大村（長崎空港）", AMD84496: "長崎", AMD84306: "西海" };
const HOURS = Array.from({ length: 13 }, (_, i) => 6 + i);

const mean = (a: number[]) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN);
const sd = (a: number[]) => {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const dateJp = (key: string) => {
  const t = new Date(`${key}T00:00:00Z`);
  return `${t.getUTCMonth() + 1}/${t.getUTCDate()}（${"日月火水木金土"[t.getUTCDay()]}）`;
};

export type ModelStat = { spdBias: number; spdMAE: number; dirBias: number | null; dirMAE: number | null; days: number };
export type Cause = { text: string; short: string; check: string };
export type StationWind = { name: string; dir: number | null; speed: number };
export type DayReport = {
  day: string;
  dateLabel: string;
  hours: number[];
  fSpd: number[];
  fDir: number[];
  oSpd: (number | null)[];
  oDir: (number | null)[];
  spdBias: number; // 予報 − 実測（練習の時間帯の平均）
  dirBias: number | null; // 予報 − 実測（＋が予報の方が右寄り＝時計回り）
  dirMAE: number | null;
  obsMeanSpd: number;
  fcShift: number | null; // 10–11時 → 13–15時の風向の変化（予報）
  obsShift: number | null; // 同（実測）
  stations: StationWind[];
  stationSpread: number | null;
  verdict: string;
  causes: Cause[];
};
export type Verification = {
  days: number;
  period: string;
  stats: Record<"rep" | "msm_w" | "msm_e" | "ecmwf" | "icon", ModelStat>;
  byWind: { label: string; dirMAE: number | null; n: number }[];
  outlook: string[];
  latest: DayReport | null;
};

export async function loadVerification(now = Date.now()): Promise<Verification | null> {
  const today = jstDate(now);
  const rows = await rest<VRow>(`verification_hourly?select=day,hour,model,f_dir,f_spd,o_dir,o_spd,n_obs&day=lt.${today}&order=day,hour,model`);
  if (rows.length === 0) return null;

  // 日 → 時刻 → モデル
  const by = new Map<string, Map<number, Map<string, VRow>>>();
  for (const r of rows) {
    const d = by.get(r.day) ?? new Map();
    const h = d.get(r.hour) ?? new Map();
    h.set(r.model, r);
    d.set(r.hour, h);
    by.set(r.day, d);
  }

  // 練習エリアの代表値 ＝ MSM 2地点の平均
  type Pt = { fDir: number; fSpd: number; oDir: number | null; oSpd: number };
  const pointOf = (h: Map<string, VRow> | undefined, model: string): Pt | null => {
    if (!h) return null;
    if (model === "rep") {
      const a = h.get("msm_w");
      const b = h.get("msm_e");
      if (!a || !b || a.f_dir == null || b.f_dir == null || a.f_spd == null || b.f_spd == null || a.o_spd == null) return null;
      return { fDir: circMean([a.f_dir, b.f_dir]), fSpd: (a.f_spd + b.f_spd) / 2, oDir: a.o_dir, oSpd: a.o_spd };
    }
    const r = h.get(model);
    if (!r || r.f_dir == null || r.f_spd == null || r.o_spd == null) return null;
    return { fDir: r.f_dir, fSpd: r.f_spd, oDir: r.o_dir, oSpd: r.o_spd };
  };

  const dayStat = (day: string, model: string) => {
    const d = by.get(day)!;
    const pts = PRACTICE.map((h) => pointOf(d.get(h), model)).filter((p): p is Pt => !!p);
    if (pts.length < 5) return null;
    const dirPts = pts.filter((p) => p.oDir != null && p.oSpd >= DIR_MIN_SPEED);
    const dirErr = dirPts.map((p) => angDiff(p.fDir, p.oDir as number));
    return {
      spdBias: mean(pts.map((p) => p.fSpd - p.oSpd)),
      spdMAE: mean(pts.map((p) => Math.abs(p.fSpd - p.oSpd))),
      dirBias: dirErr.length >= 3 ? mean(dirErr) : null,
      dirMAE: dirErr.length >= 3 ? mean(dirErr.map(Math.abs)) : null,
    };
  };

  const days = [...by.keys()].sort();
  const stats = {} as Verification["stats"];
  const recent = days.slice(-14);
  for (const model of ["rep", "msm_w", "msm_e", "ecmwf", "icon"] as const) {
    const s = recent.map((d) => dayStat(d, model)).filter((x): x is NonNullable<typeof x> => !!x);
    const dirs = s.filter((x) => x.dirMAE != null);
    stats[model] = {
      spdBias: r1(mean(s.map((x) => x.spdBias))),
      spdMAE: r1(mean(s.map((x) => x.spdMAE))),
      dirBias: dirs.length ? Math.round(mean(dirs.map((x) => x.dirBias as number))) : null,
      dirMAE: dirs.length ? Math.round(mean(dirs.map((x) => x.dirMAE as number))) : null,
      days: s.length,
    };
  }

  // 風の強さ別の風向の誤差（代表値、全期間）
  const classes = [
    { label: "風が弱い日（3 m/s 未満）", ok: (v: number) => v < 3 },
    { label: "風が中くらいの日（3〜6 m/s）", ok: (v: number) => v >= 3 && v < 6 },
    { label: "風が強い日（6 m/s 以上）", ok: (v: number) => v >= 6 },
  ];
  const hourly: { oSpd: number; err: number | null }[] = [];
  for (const d of days)
    for (const h of PRACTICE) {
      const p = pointOf(by.get(d)!.get(h), "rep");
      if (p) hourly.push({ oSpd: p.oSpd, err: p.oDir != null && p.oSpd >= 0.8 ? Math.abs(angDiff(p.fDir, p.oDir)) : null });
    }
  const byWind = classes.map((c) => {
    const e = hourly.filter((x) => c.ok(x.oSpd) && x.err != null).map((x) => x.err as number);
    return { label: c.label, dirMAE: e.length >= 5 ? Math.round(mean(e)) : null, n: e.length };
  });

  const rep = stats.rep;
  const outlook: string[] = [];
  if (rep.days >= 5) {
    const b = rep.spdBias;
    outlook.push(
      Math.abs(b) < 1
        ? `風速：直近${rep.days}日の予報（MSM）は、実測と平均 ${b >= 0 ? "+" : ""}${b} m/s で、ほぼ合っています。そのまま読んで大丈夫です。`
        : `風速：直近${rep.days}日の予報（MSM）は、実測より平均 ${Math.abs(b)} m/s ${b > 0 ? "強め" : "弱め"}です。${b > 0 ? "予報から少し引いて" : "予報に少し足して"}読むと近くなります。`,
    );
    const weak = byWind[0];
    const strong = byWind[2];
    if (weak.dirMAE != null)
      outlook.push(
        `風向：風が弱い日は誤差が平均 ${weak.dirMAE}°${strong.dirMAE != null ? `、強い日は約 ${strong.dirMAE}°` : ""}。風が弱い日の風向は、予報を信じすぎず、岸の旗・水面で確かめます。`,
      );
    const ec = stats.ecmwf;
    if (ec.days >= 5 && ec.spdBias <= -1)
      outlook.push(`ECMWF・ICONは、風速が実測より平均 ${Math.abs(ec.spdBias)} m/s 弱く出ています。この2つを見るときは、少し強めに読みます。`);
  }

  // 最新の答え合わせ：昨日以前で、練習の時間帯がそろっている最新の日
  let latest: DayReport | null = null;
  for (const day of [...days].reverse()) {
    const s = dayStat(day, "rep");
    if (!s) continue;
    latest = await buildReport(day, by.get(day)!, s, pointOf);
    break;
  }
  return { days: days.length, period: `${dateJp(days[0])}〜${dateJp(days[days.length - 1])}`, stats, byWind, outlook, latest };
}

async function buildReport(
  day: string,
  d: Map<number, Map<string, VRow>>,
  s: { spdBias: number; spdMAE: number; dirBias: number | null; dirMAE: number | null },
  pointOf: (h: Map<string, VRow> | undefined, model: string) => { fDir: number; fSpd: number; oDir: number | null; oSpd: number } | null,
): Promise<DayReport> {
  const pts = HOURS.map((h) => pointOf(d.get(h), "rep"));
  const fDir = pts.map((p) => (p ? p.fDir : NaN));
  const oDir = pts.map((p) => (p && p.oDir != null && p.oSpd >= DIR_MIN_SPEED ? p.oDir : null));
  const shift = (dirs: (number | null)[]) => {
    const a = [10, 11].map((h) => dirs[h - 6]).filter((v): v is number => v != null && !Number.isNaN(v));
    const b = [13, 14, 15].map((h) => dirs[h - 6]).filter((v): v is number => v != null && !Number.isNaN(v));
    return a.length && b.length ? Math.round(angDiff(circMean(b), circMean(a))) : null;
  };
  const obsMeanSpd = mean(PRACTICE.map((h) => pts[h - 6]?.oSpd).filter((v): v is number => v != null));

  // 3つのアメダスの、練習の時間帯の風
  const start = new Date(Date.parse(`${day}T10:00:00+09:00`)).toISOString();
  const end = new Date(Date.parse(`${day}T16:00:00+09:00`)).toISOString();
  let stations: StationWind[] = [];
  try {
    const obs = await rest<ObsRow>(`observation?select=station,obs_time,wind_dir,wind_speed&station=in.(AMD84371,AMD84496,AMD84306)&obs_time=gte.${start}&obs_time=lt.${end}&order=obs_time`);
    stations = Object.keys(STATION_NAMES)
      .map((k) => {
        const o = obs.filter((r) => r.station === k && r.wind_speed != null);
        if (!o.length) return null;
        const dirs = o.filter((r) => r.wind_dir != null && (r.wind_speed as number) >= 1);
        // 風速で重みを付けたベクトル平均
        let x = 0;
        let y = 0;
        for (const r of dirs) {
          x += Math.sin(((r.wind_dir as number) * Math.PI) / 180) * (r.wind_speed as number);
          y += Math.cos(((r.wind_dir as number) * Math.PI) / 180) * (r.wind_speed as number);
        }
        return { name: STATION_NAMES[k], dir: dirs.length >= 6 ? Math.round(norm((Math.atan2(x, y) * 180) / Math.PI)) : null, speed: r1(mean(o.map((r) => r.wind_speed as number))) };
      })
      .filter((v): v is StationWind => !!v);
  } catch {
    stations = [];
  }
  const sDirs = stations.map((v) => v.dir).filter((v): v is number => v != null);
  let spread: number | null = null;
  if (sDirs.length >= 2) {
    spread = 0;
    for (let i = 0; i < sDirs.length; i++) for (let j = i + 1; j < sDirs.length; j++) spread = Math.max(spread, Math.abs(angDiff(sDirs[i], sDirs[j])));
  }

  const fcShift = shift(fDir);
  const obsShift = shift(oDir);
  const sb = r1(s.spdBias);
  const db = s.dirBias != null ? Math.round(s.dirBias) : null;

  // どう外れたか（1文）
  const parts: string[] = [];
  parts.push(Math.abs(sb) < 1 ? "風速はほぼ合っていた" : `風速は実測より ${Math.abs(sb)} m/s ${sb > 0 ? "強く" : "弱く"}出ていた`);
  if (db != null) parts.push(Math.abs(db) < 10 ? "風向もほぼ合っていた" : `風向は実測より平均 ${Math.abs(db)}° ${db > 0 ? "右（時計回り）" : "左（反時計回り）"}寄りだった`);
  else parts.push("実測の風が弱く、風向は比べにくかった");
  const verdict = parts.join("。") + "。";

  // 急な風の変化（前線の通過のような動き）：1時間で風向が60°以上、または風速が3.5 m/s以上変わった時刻
  const jumpOf = (dirs: (number | null)[], spd: (number | null)[]) => {
    let best: { h: number; deg: number; dv: number; score: number } | null = null;
    for (let i = 1; i < HOURS.length; i++) {
      const a = dirs[i - 1];
      const b = dirs[i];
      const deg = a != null && b != null && !Number.isNaN(a) && !Number.isNaN(b) ? Math.abs(angDiff(b, a)) : 0;
      const s0 = spd[i - 1];
      const s1 = spd[i];
      const dv = s0 != null && s1 != null && !Number.isNaN(s0) && !Number.isNaN(s1) ? s1 - s0 : 0;
      const score = deg / 30 + Math.abs(dv) / 1.75;
      if (!best || score > best.score) best = { h: HOURS[i], deg: Math.round(deg), dv: r1(dv), score };
    }
    return best && (best.deg >= 60 || Math.abs(best.dv) >= 3.5) ? best : null;
  };
  const obsJump = jumpOf(oDir, pts.map((p) => (p ? p.oSpd : null)));
  const fcJump = jumpOf(fDir, pts.map((p) => (p ? p.fSpd : null)));

  // 考えられる原因（仮説）と、確かめ方
  const causes: Cause[] = [];
  if (obsJump) {
    const gap = fcJump ? obsJump.h - fcJump.h : null;
    const detail = `実測では${obsJump.h - 1}〜${obsJump.h}時に${obsJump.deg >= 60 ? `風向が約${obsJump.deg}°` : ""}${obsJump.deg >= 60 && Math.abs(obsJump.dv) >= 3.5 ? "、" : ""}${Math.abs(obsJump.dv) >= 3.5 ? `風速が${Math.abs(obsJump.dv)} m/s ${obsJump.dv > 0 ? "上がる" : "下がる"}` : ""}急な変化があった。`;
    causes.push({
      short: gap == null || Math.abs(gap) <= 0 ? "急な風の変化：予報にほとんど出ていなかった" : `急な風の変化：予報より${Math.abs(gap)}時間${gap > 0 ? "遅れた" : "早かった"}`,
      text:
        detail +
        (fcJump && gap != null
          ? `予報では${fcJump.h - 1}〜${fcJump.h}時ごろに同じような変化が出ていて、${Math.abs(gap)}時間${gap > 0 ? "遅れて" : "早く"}起きた。前線が通ったときの動きで、通る時刻が数時間ずれるのは、前線の予報でよくあること。`
          : "予報には、この変化がほとんど出ていなかった。前線が通ったときのような動きで、前線の位置や速さが予報とずれていた可能性がある。"),
      check: "当日の天気図（実況）で、前線が練習エリアを通った時刻を確かめる。気圧が底を打った時刻と、気温が急に下がった時刻も、一致するか見る。",
    });
  }
  const sameSpeedTrend =
    stations.length >= 2 ? stations.filter((v) => (sb < 0 ? v.speed > obsMeanSpd * 0.8 : v.speed < obsMeanSpd * 1.2)).length : 0;
  if (obsMeanSpd < 2.5)
    causes.push({
      short: "風が弱い日：局地的な風が向きを決め、予報の風向は外れやすい",
      text: "風が弱い日だった。弱い日は、大きな気圧配置の風より、地形や海陸風のような局地的な風が向きを決めるので、予報の風向は外れやすい。",
      check: spread != null ? `3つのアメダスの風向の差は最大 ${Math.round(spread)}°。差が大きいほど、局地的な風が支配していた。` : "3つのアメダスの風向を見比べる。バラバラなら局地風。",
    });
  if (sb <= -1.5)
    causes.push({
      short: "実測が強い：空港は遮る山がなく、予報（5km平均）は弱く出やすい（場所の違い）",
      text: "実測の方が強かった。空港は海に突き出た埋立地で、周りに山が無く風が弱まらない。5km四方の平均になる予報は、陸の摩擦で弱めに出る（場所の違い）。気圧配置の風そのものが、予報より強かった可能性もある。",
      check:
        stations.length >= 2
          ? `長崎・西海の風速も予報より強ければ（今回は${sameSpeedTrend}地点が同じ傾向）、気圧配置の予報の外れ。空港だけなら、場所の特性。`
          : "長崎・西海の風速も見て、同じ傾向なら気圧配置の予報の外れ。空港だけなら場所の特性。",
    });
  if (sb >= 1.5)
    causes.push({
      short: "予報が強い：前線・低気圧の遅れ、または雲や雨で風が弱まった可能性",
      text: "予報の方が強かった。前線や低気圧の動きが予報より遅れた（早まった）、または雲や雨で風が弱まった可能性がある。",
      check: "当日の天気図で、前線の位置が予報の位置とずれていなかったかを見る。雨・雲の様子も確かめる。",
    });
  if (db != null && Math.abs(db) >= 20)
    causes.push({
      short: `風向が${db > 0 ? "右" : "左"}寄り：予報の地形は滑らかで、山による風向の曲がりが出ない`,
      text: `予報の風向が${db > 0 ? "右" : "左"}寄りにずれた。予報の地形は滑らかで、山の影響による風向の曲がりが出ない。観測点が湾の反対側にあることも関係する。`,
      check: spread != null ? `3つのアメダスの風向の差が小さければ（今回は最大 ${Math.round(spread)}°）、大きな流れの予報のずれ。差が大きければ、地形の影響。` : "3つのアメダスの風向をそろえて見る。",
    });
  if (fcShift != null && obsShift != null && Math.abs(fcShift - obsShift) >= 25)
    causes.push({
      short: "午後の振れが違う：日射・雲の違いで、海風の立ち上がりがずれた可能性",
      text: `午後の振れが違った。予報は${Math.abs(fcShift)}°${fcShift >= 0 ? "右" : "左"}へ、実測は${Math.abs(obsShift)}°${obsShift >= 0 ? "右" : "左"}へ変わった。日射や雲の違いで、海風の立ち上がりが予報とずれた可能性がある。`,
      check: "当日の雲の量（晴れていたか）と、気温の上がり方を思い出す。晴れて気温が上がったのに振れなかった、などを記録する。",
    });
  if (causes.length === 0)
    causes.push({ short: "大きな外れはなかった：今回の予報はそのまま使えた", text: "大きな外れはなかった。今回の予報は、そのまま使えた。", check: "外れなかった日の「前ぶれ」（雲・気温・水面）も記録しておくと、当たる日の特徴が分かる。" });

  return {
    day,
    dateLabel: dateJp(day),
    hours: HOURS,
    fSpd: pts.map((p) => (p ? r1(p.fSpd) : NaN)),
    fDir: fDir.map((v) => (Number.isNaN(v) ? NaN : Math.round(v))),
    oSpd: pts.map((p) => (p ? r1(p.oSpd) : null)),
    oDir,
    spdBias: sb,
    dirBias: db,
    dirMAE: s.dirMAE != null ? Math.round(s.dirMAE) : null,
    obsMeanSpd: r1(obsMeanSpd),
    fcShift,
    obsShift,
    stations,
    stationSpread: spread != null ? Math.round(spread) : null,
    verdict,
    causes: causes.slice(0, 3),
  };
}

export const dirText = (d: number) => `${Math.round(d)}° ${jpDir(d)}`;
