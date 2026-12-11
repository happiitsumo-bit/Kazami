// 練習日の予測だけを取り出す（ウィジェット用）。練習する曜日は PRACTICE_DAYS（環境変数）か、?days= で指定する。
import type { Forecast } from "./forecast";
import { dirAt, dayLabel, headlineText, jpDir, makeDay, norm, speedAt, summarize } from "./wind";
import { buildWhy } from "./why";
import type { Verification } from "./verify";

const WD_NAMES: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
  日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6,
};
const WD_JP = "日月火水木金土";
const JST = 9 * 3600 * 1000;
const DEFAULT_DAYS = "sat,sun";
const CUTOFF_HOUR = 17; // 練習日の17時を過ぎたら、次の練習日を出す

/** "sat,sun" / "土,日" / "6,0" を曜日の番号（日=0）の配列に */
export function parseWeekdays(v: string | null | undefined): number[] {
  const out = new Set<number>();
  for (const tok of (v || DEFAULT_DAYS).split(/[,\s、]+/).filter(Boolean)) {
    const k = tok.toLowerCase();
    if (k in WD_NAMES) out.add(WD_NAMES[k]);
    else if (/^[0-6]$/.test(k)) out.add(+k);
  }
  return [...out].sort();
}
export const weekdayText = (days: number[]) => [...days].sort((a, b) => (a || 7) - (b || 7)).map((d) => WD_JP[d]).join("・"); // 月〜日の順

const jstDate = (ms: number) => new Date(ms + JST).toISOString().slice(0, 10);
const weekday = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();

export type WidgetData =
  | {
      ok: true;
      none: false;
      fetched: string; // 予報の取得時刻（日本時間）
      schedule: string; // 練習する曜日
      day: { key: string; date: string; rel: string; daysAhead: number };
      headline: string;
      level: "calm" | "moderate" | "strong";
      levelLabel: string;
      caution: string | null; // 注意が必要なときの一言
      wind: { dirDeg: number; dirJp: string; speedMin: number; speedMax: number; gustMax: number | null };
      shift: { big: boolean; side: "右" | "左"; startHour: number | null; amountDeg: number };
      rainFrom: number | null;
      confidence: "高" | "中" | "低";
      hours: { h: number; dirDeg: number; dirJp: string; speed: number }[];
      why: string[]; // 理由（短い文2つ）
    }
  | {
      ok: true;
      none: true;
      fetched: string;
      schedule: string;
      message: string;
      next: { key: string; date: string; daysAhead: number } | null;
      /** 練習日が予報の範囲（約3日）に入るまでの間に出す、前日の予報の答え合わせ */
      review: Review | null;
    };

export type Review = { dateLabel: string; verdict: string; causes: string[]; outlook: string[]; basis: string };

export function toReview(v: Verification | null | undefined): Review | null {
  if (!v?.latest) return null;
  return {
    dateLabel: v.latest.dateLabel,
    verdict: v.latest.verdict,
    causes: v.latest.causes.slice(0, 2).map((c) => c.short),
    outlook: v.outlook.slice(0, 2),
    basis: "長崎空港のアメダスとの比較（練習エリアから約9km）",
  };
}

/** now（ミリ秒）時点で、次に来る練習日の予測を作る。date を渡すとその日を使う */
export function buildWidget(fc: Forecast, opts: { weekdays: number[]; now?: number; date?: string; verification?: Verification | null }): WidgetData {
  const now = opts.now ?? Date.now();
  const today = jstDate(now);
  const hour = new Date(now + JST).getUTCHours();
  const schedule = weekdayText(opts.weekdays);
  const label = (key: string) => dayLabel(key, today);

  // 候補の日付：今日から14日先まで（予報があるのは約3日先まで）
  let target: string | null = null;
  let next: { key: string; date: string; daysAhead: number } | null = null;
  for (let i = 0; i <= 14; i++) {
    const key = jstDate(Date.parse(`${today}T00:00:00Z`) + i * 86400e3);
    if (opts.date ? key !== opts.date : !opts.weekdays.includes(weekday(key))) continue;
    if (!opts.date && i === 0 && hour >= CUTOFF_HOUR) continue;
    if (fc.days[key]) {
      target = key;
      break;
    }
    next ??= { key, date: label(key).date, daysAhead: i };
    if (opts.date) break;
  }
  if (!target) {
    return {
      ok: true,
      none: true,
      fetched: fc.fetched,
      schedule,
      next,
      message: next
        ? `次の練習日 ${next.date} の予報は、まだ出ていません（予報は約3日先まで）。それまでは、前日の予報の答え合わせを表示します。`
        : `練習日（${schedule}）が見つかりません。`,
      review: toReview(opts.verification),
    };
  }

  const day = makeDay(fc, target);
  const S = summarize(day);
  const why = buildWhy(day);
  const l = label(target);
  const daysAhead = Math.round((Date.parse(target) - Date.parse(today)) / 86400e3);
  const level = S.smax < 3 ? "calm" : S.smax < 6.5 ? "moderate" : "strong";
  const levelLabel = { calm: "微風", moderate: "軽〜中風", strong: "強め" }[level];
  const caution =
    S.rainFrom != null ? `${S.rainFrom}時ごろから雨の予報`
    : S.gmax != null && S.gmax >= 10 ? `突風 ${S.gmax.toFixed(0)} m/s の予報`
    : S.agree === "bad" ? "モデルで予報が分かれています"
    : null;
  return {
    ok: true,
    none: false,
    fetched: fc.fetched,
    schedule,
    day: { key: target, date: l.date, rel: l.rel || (daysAhead === 0 ? "今日" : `${daysAhead}日後`), daysAhead },
    headline: headlineText(S),
    level,
    levelLabel,
    caution,
    wind: {
      dirDeg: Math.round(norm(S.mean)),
      dirJp: jpDir(S.mean),
      speedMin: +S.smin.toFixed(1),
      speedMax: +S.smax.toFixed(1),
      gustMax: S.gmax != null ? +S.gmax.toFixed(1) : null,
    },
    shift: { big: S.big, side: S.side, startHour: S.startH, amountDeg: Math.round(Math.abs(S.peak)) },
    rainFrom: S.rainFrom,
    confidence: S.agree === "good" && S.othersAgree.length > 0 ? "高" : S.agree === "bad" ? "低" : "中",
    hours: [10, 12, 14].map((h) => ({ h, dirDeg: Math.round(norm(dirAt(day, h))), dirJp: jpDir(dirAt(day, h)), speed: +speedAt(day, h).toFixed(1) })),
    why: why.story.slice(1, 3),
  };
}

