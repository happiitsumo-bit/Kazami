// 「なぜこの風になるのか」を、予報データから組み立てる（画面に依存しない純粋な関数）。
// 数値はあくまで目安。周辺4点の気圧差から風の目安を出す部分は、約400km四方の大きな流れだけを見ている。
import { PRACTICE_HOURS, angDiff, circMean, dirAt, gustAt, idx, isRain, jpDir, norm, speedAt, summarize, type Day } from "./wind";

export type Tone = "good" | "info" | "warn";
export type WhyItem = { key: string; icon: string; title: string; status: string; text: string; tone: Tone; term: string };

const R = Math.PI / 180;
const RHO = 1.25; // 空気の密度 kg/m3
const F = 2 * 7.292e-5 * Math.sin(32.9 * R); // コリオリのパラメータ（北緯32.9°）
// 周辺4点（ecmwf）の位置から、南北・東西の距離 km
const LY = (34.8 - 31.0) * 111.2;
const LX = (132.0 - 127.6) * Math.cos(32.9 * R) * 111.2;

const finite = (a: number[]) => a.filter((v) => Number.isFinite(v));
const avg = (a: number[]) => {
  const v = finite(a);
  return v.length ? v.reduce((p, q) => p + q, 0) / v.length : NaN;
};
const hoursOf = (a: number[], hs: number[]) => hs.map((h) => a[idx(h)]);
const month = (key: string) => +key.slice(5, 7);

/* ---------- 周辺の気圧から、大きな流れの風を見積もる ---------- */
export type Synoptic = {
  pN: number;
  pS: number;
  pE: number;
  pW: number;
  gradient: number; // 約400kmあたりの気圧差 hPa
  highSide: "北" | "南" | "東" | "西";
  geoSpeed: number; // 地衡風 m/s
  geoFrom: number; // 地衡風が吹いてくる向き °
  surfSpeed: number; // 海上の風の目安 m/s（地衡風の約0.65倍）
  surfFrom: number; // 同、吹いてくる向き °（摩擦で約20°低気圧側へ）
};

export function synoptic(day: Day, hs = PRACTICE_HOURS): Synoptic | null {
  const r = day.raw.ext.reg;
  if (!r) return null;
  const pN = avg(hoursOf(r.n, hs));
  const pS = avg(hoursOf(r.s, hs));
  const pE = avg(hoursOf(r.e, hs));
  const pW = avg(hoursOf(r.w, hs));
  if (![pN, pS, pE, pW].every(Number.isFinite)) return null;
  const dpdx = ((pE - pW) * 100) / (LX * 1000); // Pa/m（東へ増える＋）
  const dpdy = ((pN - pS) * 100) / (LY * 1000); // Pa/m（北へ増える＋）
  const ug = -dpdy / (RHO * F);
  const vg = dpdx / (RHO * F);
  const geoSpeed = Math.hypot(ug, vg);
  const geoFrom = norm((Math.atan2(-ug, -vg) * 180) / Math.PI);
  const gradient = (Math.hypot(dpdx, dpdy) * 400e3) / 100;
  const highSide: Synoptic["highSide"] =
    Math.abs(dpdy) >= Math.abs(dpdx) ? (dpdy > 0 ? "北" : "南") : dpdx > 0 ? "東" : "西";
  return { pN, pS, pE, pW, gradient, highSide, geoSpeed, geoFrom, surfSpeed: geoSpeed * 0.65, surfFrom: norm(geoFrom - 20) };
}

const dirBand = (d: number, from: number, to: number) => (from <= to ? d >= from && d <= to : d >= from || d <= to);

/* ---------- 今日の理由 ---------- */
export function buildWhy(day: Day): { items: WhyItem[]; story: string[] } {
  const items: WhyItem[] = [];
  let patternStory = "";
  let changeStory = "";
  const S = summarize(day);
  const E = day.raw.ext;
  const P = PRACTICE_HOURS;
  const syn = synoptic(day);
  const spd = S.smax - S.smin < 1.5 ? (S.smin + S.smax) / 2 : S.smax;
  const wind = `${jpDir(S.mean)}の風 ${S.smin.toFixed(0)}–${S.smax.toFixed(0)} m/s`;

  // 1) 気圧配置
  if (syn) {
    const winter = [11, 12, 1, 2, 3].includes(month(day.key));
    let status: string;
    let text: string;
    let tone: Tone = "info";
    if (syn.gradient < 1.5) {
      status = "気圧の差が小さい（等圧線がまばら）";
      text = `周辺400kmの気圧差は約${syn.gradient.toFixed(1)} hPaしかありません。大きな風の流れが弱いので、風は弱めで、日射による海風や地形など、湾の中の局地的な理由で向きが決まります。`;
    } else if (winter && dirBand(syn.geoFrom, 290, 360) && syn.gradient >= 3) {
      status = "冬型に近い気圧配置（北西の風）";
      text = `${syn.highSide}側ほど気圧が高く、周辺400kmで約${syn.gradient.toFixed(1)} hPaの差があります。この差が、北西から吹く風を作っています。西高東低の冬型では、風向は安定し、風速は強くなります。`;
      tone = "warn";
    } else if (dirBand(syn.geoFrom, 150, 250)) {
      status = "南寄りの風を作る気圧配置";
      text = `${syn.highSide}側ほど気圧が高く、周辺400kmで約${syn.gradient.toFixed(1)} hPaの差があります。西から低気圧や前線が近づくときによくある形で、南寄りの風が強まります。天気は下り坂になりやすい形です。`;
    } else {
      status = `${syn.highSide}側ほど気圧が高い`;
      text = `周辺400kmで約${syn.gradient.toFixed(1)} hPaの気圧差があり、${jpDir(syn.surfFrom)}寄りの風を作る向きです。風を背にして立つと、左手側が低気圧、右手側が高気圧になります。`;
    }
    items.push({ key: "pattern", icon: "気圧", title: "気圧配置", status, text, tone, term: winter && tone === "warn" ? "winter-pattern" : "pressure-wind" });
    patternStory =
      syn.gradient < 1.5 || tone === "warn" || dirBand(syn.geoFrom, 150, 250)
        ? status + "。"
        : `周辺では${syn.highSide}側ほど気圧が高く、${jpDir(syn.surfFrom)}寄りの風を作る配置です。`;

    // 2) 風の強さ
    const ratio = spd / Math.max(0.5, syn.surfSpeed);
    let st: string;
    let tx: string;
    let tn: Tone = "info";
    if (syn.gradient < 1.5) {
      st = "気圧差が小さいので、風は弱めが基本";
      tx = `気圧差からの目安は約${syn.surfSpeed.toFixed(1)} m/s。予報は${spd.toFixed(1)} m/s で、この日は地形や日射による局地的な風が中心です。`;
    } else if (ratio > 1.5) {
      st = "予報は、気圧差からの目安より強め";
      tx = `気圧差から見積もると、海上の風は約${syn.surfSpeed.toFixed(1)} m/s。予報は${spd.toFixed(1)} m/s と強く、地形や海風による加速が効いている可能性があります。実際の風を確かめたい日です。`;
      tn = "warn";
    } else if (ratio < 0.6) {
      st = "予報は、気圧差からの目安より弱め";
      tx = `気圧差から見積もると、海上の風は約${syn.surfSpeed.toFixed(1)} m/s。予報は${spd.toFixed(1)} m/s と弱めです。湾が陸に囲まれていて、摩擦で風が弱まる向きに働いている可能性があります。`;
    } else {
      st = "気圧差と予報の風速がほぼ合っている";
      tx = `気圧差から見積もると、海上の風は約${syn.surfSpeed.toFixed(1)} m/s。予報の${spd.toFixed(1)} m/s と近く、大きな流れから素直に決まっている風です。`;
      tn = "good";
    }
    items.push({ key: "strength", icon: "風速", title: "風の強さ", status: st, text: tx, tone: tn, term: "pressure-wind" });
  }

  // 3) 気圧の変化
  const p = E.pressure;
  const dp5 = p[idx(15)] - p[idx(10)];
  const dp12 = p[idx(18)] - p[idx(6)];
  if (Number.isFinite(dp5) && Number.isFinite(dp12)) {
    let status: string;
    let text: string;
    let tone: Tone = "info";
    if (dp5 <= -2 || dp12 <= -4) {
      status = "気圧が下がっている（崩れる方向）";
      text = `練習の時間帯（10〜15時）に気圧が${Math.abs(dp5).toFixed(1)} hPa下がる予報です。低気圧や前線が近づくときの動きで、風が強まったり、雲が増えたり、雨が降りやすくなります。`;
      tone = "warn";
    } else if (dp5 >= 2 || dp12 >= 4) {
      status = "気圧が上がっている（回復する方向）";
      text = `練習の時間帯に気圧が${dp5.toFixed(1)} hPa上がる予報です。前線が通り過ぎて、冷たい空気が入ってくる場面です。北西の風が強まりやすく、空は晴れてきます。`;
      tone = "info";
    } else {
      status = "気圧は安定している";
      text = `練習の時間帯の気圧の変化は${dp5 >= 0 ? "+" : ""}${dp5.toFixed(1)} hPaで、ほとんど動きません。天気の急な変化は起きにくい日です。`;
      tone = "good";
    }
    items.push({ key: "tendency", icon: "変化", title: "気圧の変化", status, text, tone, term: "pressure-change" });
  }

  // 4) 前線らしき動き：1日の気圧の谷（最低）の前後で、風向が大きく変わる
  const pr = finite(p);
  if (pr.length === p.length) {
    let minI = 0;
    p.forEach((v, i) => {
      if (v < p[minI]) minI = i;
    });
    if (minI >= 2 && minI <= p.length - 3) {
      const before = circMean([dirAt(day, 6 + minI - 2), dirAt(day, 6 + minI - 1)]);
      const after = circMean([dirAt(day, 6 + minI + 1), dirAt(day, 6 + minI + 2)]);
      const turn = angDiff(after, before);
      if (Math.abs(turn) >= 40 && p[minI] < Math.min(p[0], p[p.length - 1]) - 0.8) {
        const h = 6 + minI;
        items.push({
          key: "front",
          icon: "前線",
          title: "前線や気圧の谷が通る可能性",
          status: `${h}時ごろに、気圧が底を打って風向が${Math.round(Math.abs(turn))}°変わる`,
          text: `${h}時ごろに気圧が最も低くなり、前後で風向が${jpDir(before)}から${jpDir(after)}へ変わる予報です。前線や気圧の谷が通るときによくある動きで、通過前後は風向・風速が急に変わり、にわか雨や突風を伴うことがあります。ただし、データだけでは前線かどうかは決められないので、天気図で前線が九州の近くにあるかを確認してください。`,
          tone: "warn",
          term: "front",
        });
        changeStory = `${h}時ごろに、前線や気圧の谷が通るような風の変化があります（天気図で確認）。`;
      }
    }
  }

  // 5) 日射と海風
  const cloud = avg(hoursOf(E.cloud, P));
  const heat = E.temp[idx(14)] - E.temp[idx(8)];
  if (Number.isFinite(cloud) && Number.isFinite(heat)) {
    const sunny = cloud < 40;
    const weakFlow = (syn ? syn.surfSpeed : spd) < 3.5;
    let status: string;
    let text: string;
    let tone: Tone = "info";
    if (sunny && weakFlow && heat >= 3) {
      status = "海風が入りやすい日";
      text = `雲が少なく（雲量${Math.round(cloud)}%）、日中に${heat.toFixed(1)}℃上がる予報で、大きな風も弱いので、昼に陸が温まって海風が立ち上がりやすい条件です。午後に風向がじわじわ変わり、風が強まる可能性があります。`;
      tone = "good";
    } else if (!sunny) {
      status = "雲が多く、海風はあまり期待できない";
      text = `練習時間の雲量は約${Math.round(cloud)}%と多めです。日射で陸が温まりにくいので、海風のような昼間の変化は起きにくく、風は大きな流れで決まります。`;
    } else if (!weakFlow) {
      status = "大きな風が強いので、海風は目立たない";
      text = `晴れていても、大きな風が強い（約${(syn ? syn.surfSpeed : spd).toFixed(0)} m/s）ので、日射による海風はかき消されます。風向は気圧配置に従います。`;
    } else {
      status = "日射による変化は小さい";
      text = `晴れて風も弱めですが、日中の気温上昇が${heat.toFixed(1)}℃と小さく、海風が立ち上がる力は弱めです。`;
    }
    items.push({ key: "sea", icon: "日射", title: "日射と海風", status, text, tone, term: "sea-breeze" });
  }

  // 5b) 雲の高さ別・日射
  const cl = avg(hoursOf(E.cloudLow, P));
  const cm = avg(hoursOf(E.cloudMid, P));
  const ch = avg(hoursOf(E.cloudHigh, P));
  const rad = Math.max(...finite(hoursOf(E.radiation, P)), 0);
  if ([cl, cm, ch].every(Number.isFinite)) {
    const parts = `低い雲${Math.round(cl)}%・中くらいの雲${Math.round(cm)}%・高い雲${Math.round(ch)}%`;
    const falling = Number.isFinite(dp5) && dp5 <= -1.5;
    let status: string;
    let text: string;
    let tone: Tone = "info";
    if (ch >= 60 && falling) {
      status = "高い雲が広がり、気圧も下がっている";
      text = `${parts}。高い雲（筋のような薄い雲）が多く、気圧も下がっているので、低気圧や前線が近づく合図です。今は晴れでも、あとで風向が南寄りに変わり、天気は下り坂になる方向です。`;
      tone = "warn";
    } else if (cl >= 60) {
      status = "低い雲が多い（日射が遮られ、雲の下は風が乱れる）";
      text = `${parts}。低い雲が多いと、日射が弱まって海風は育ちにくく、雲の下ではブローが降りてきたり、雲の影に入ると風が落ちたりします。`;
    } else if (cl + cm + ch < 60) {
      status = "雲が少なく、日射が強い";
      text = `${parts}。日射量は最大で約${Math.round(rad)} W/m²（夏の晴れた日の昼で約1000）。日が差す間は、陸が温まって海風が育ちやすくなります。`;
      tone = "good";
    } else {
      status = "雲は中くらい（切れ間がある）";
      text = `${parts}。雲が切れて日が差すと、数分〜十数分後に風が強まったり、向きが変わったりすることがあります。雲の切れ目と風の変化を見比べてみてください。`;
    }
    items.push({ key: "cloud", icon: "雲", title: "雲の高さ", status, text, tone, term: "cloud-types" });
  }

  // 5c) 上空の風と海面の風の向きの差（約760m）
  const dir925 = circMean(finite(hoursOf(E.w925.dir, P)));
  const spd925 = avg(hoursOf(E.w925.spd, P));
  if (finite(hoursOf(E.w925.dir, P)).length >= 4 && Number.isFinite(spd925)) {
    const diff = angDiff(dir925, S.mean);
    let status: string;
    let text: string;
    let tone: Tone = "info";
    // 海面の摩擦で、上空の風は海面より10〜30°ほど時計回りにずれるのがふつう。それより大きく／逆向きにずれるときに意味がある
    if (diff > 40) {
      status = "上空の風が、海面より大きく時計回りにずれている";
      text = `約760m上空の風は${Math.round(dir925)}°（${jpDir(dir925)}）、海面は${Math.round(S.mean)}°（${jpDir(S.mean)}）で、上空の方が${Math.round(diff)}°時計回りです。暖かい空気が入ってくる向きで、前線や低気圧が近づき、天気が下り坂になる目安です。`;
      tone = "warn";
    } else if (diff < -5) {
      status = "上空の風が、海面より反時計回りにずれている";
      text = `約760m上空の風は${Math.round(dir925)}°（${jpDir(dir925)}）、海面は${Math.round(S.mean)}°（${jpDir(S.mean)}）で、上空の方が${Math.round(Math.abs(diff))}°反時計回りです。冷たい空気が入ってくる向きで、前線が通った後に多く、空気が不安定になってブローや振れが大きくなりやすい目安です。`;
      tone = "warn";
    } else {
      status = "上空と海面の風向がそろっている";
      text = `約760m上空の風は${Math.round(dir925)}°、海面は${Math.round(S.mean)}°で、向きの差は${Math.round(diff)}°です（ふつうは10〜30°ほど上空が時計回り）。大きな流れが安定していて、風向も安定しやすい状態です。`;
      tone = "good";
    }
    if (spd925 >= 12) {
      text += ` 上空の風が約${spd925.toFixed(0)} m/sと強いので、強い風が海面に降りてくるとブローになります。`;
      tone = "warn";
    }
    items.push({ key: "upper", icon: "上空", title: "上空の風", status, text, tone, term: "upper-wind" });
  }

  // 6) 雲・雨
  const rainSum = finite(hoursOf(E.precip, P)).reduce((a, b) => a + b, 0);
  const rainH = P.find((h) => isRain(day.raw.wx[idx(h)]));
  if (S.rainFrom != null || rainSum >= 0.5) {
    items.push({
      key: "rain",
      icon: "雨",
      title: "雨と風",
      status: `${rainH ?? S.rainFrom}時ごろから雨の予報（練習時間で約${rainSum.toFixed(1)} mm）`,
      text: "雨雲の下では、冷たい空気が降りてきて、風向が急に変わったり、突風が出たりします。雨雲の動きは天気図の前線と合わせて見ると、いつ通るかが分かりやすくなります。雨が上がると風が落ち着くことが多い一方で、風向は入れ替わっています。",
      tone: "warn",
      term: "front",
    });
  }

  // 7) 突風
  const gm = Math.max(...P.map((h) => (gustAt(day, h) ?? NaN)).filter(Number.isFinite));
  if (Number.isFinite(gm) && spd > 0) {
    const gf = Math.round((gm / Math.max(1, speedAt(day, 13))) * 10) / 10; // 表示する値で判定する
    const rough = gf >= 1.6;
    items.push({
      key: "gust",
      icon: "突風",
      title: "ブロー（突風）",
      status: rough ? `突風は平均の約${gf.toFixed(1)}倍。ブローが大きい日` : `突風は平均の約${gf.toFixed(1)}倍。ブローは小さめ`,
      text: rough
        ? `平均風速の1.6倍以上の突風が予報されています。風が乱れやすく、ブローとの差が大きい日です。風上側の水面の色が濃くなった所を見て、先読みしたいところです。`
        : `突風は最大で${gm.toFixed(1)} m/sです。平均風速との差は小さく、風は比較的安定しています。`,
      tone: rough ? "warn" : "good",
      term: "gust",
    });
  }

  // 8) 地形
  if (dirBand(S.mean, 250, 360) && spd >= 3) {
    items.push({
      key: "terrain",
      icon: "地形",
      title: "地形の影響",
      status: "西〜北寄りの風は、西側の山を越えてくる",
      text: "練習エリアの風上（西〜北西側）には琴海側の山があり、風はその山を越えてきます。岸に近いほど風が弱く、向きが乱れやすい傾向があります。沖（東寄り）に出るほど風が安定して強くなります。",
      tone: "info",
      term: "terrain",
    });
  }

  // 9) 振れ
  const s = S;
  items.push({
    key: "shift",
    icon: "振れ",
    title: "風の振れ",
    status: s.big && s.startH != null ? `${s.startH}時ごろから${s.side}へ約${Math.round(Math.abs(s.peak))}°` : "時間による大きな振れはない",
    text: s.big
      ? `10〜11時の平均から、${s.startH}時ごろから風が${s.side}に振れていく予報です。${s.othersAgree.length ? "他のモデルも同じ向きです。" : "ただしMSMだけの予報なので、実際の風を見て判断してください。"}数分おきの細かい振れは、天気予報では分かりません。`
      : "予報では、練習の時間帯に風向が大きく変わることはありません。数分おきの細かい振れは、天気予報では分かりません。",
    tone: s.big ? "warn" : "good",
    term: "shift",
  });
  if (!changeStory) {
    if (s.big && s.startH != null) changeStory = `${s.startH}時ごろから${s.side}へ約${Math.round(Math.abs(s.peak) / 5) * 5}°振れる予報です。`;
    else {
      const t = items.find((i) => i.key === "tendency");
      if (t) changeStory = t.status + "。";
    }
  }
  const story = [`練習時間は${wind}。`, patternStory, changeStory].filter(Boolean);

  return { items, story };
}
