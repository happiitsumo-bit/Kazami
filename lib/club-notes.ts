// 部の上級者の知見。条件に合う日に、「海での見方」タブに表示する。
// ここに足すだけで、画面に出ます。書き方は下の例を見てください。
//
// 注意：このアプリは、URLを知っていれば誰でも見られます。
// 「部内のみ」の内容を足すときは、先に Vercel の Deployment Protection（パスワード保護）を有効にしてください。
import { jpDir, summarize, type Day } from "./wind";

export type ClubNote = {
  id: string;
  title: string;
  body: string; // 本文。短い文を1行ずつ（改行で区切る）
  author?: string; // 書いた人（学年・役職など）
  when?: {
    dir?: [number, number]; // 風向の範囲（°）。例: [290, 350]。360をまたぐときは [330, 30]
    speed?: [number, number]; // 風速の範囲（m/s）
    months?: number[]; // 月（1〜12）
    rain?: boolean; // 雨の予報があるとき true
    bigShift?: boolean; // 大きな振れの予報があるとき true
  };
  visibility: "部内のみ" | "外にも出せる";
};

export const CLUB_NOTES: ClubNote[] = [
  // 例（コメントを外して書き換えてください）：
  // {
  //   id: "nw-kotomi",
  //   title: "北西の風の日は、琴海側の岸寄りを避ける",
  //   body: "山を越えた風で弱く、向きも乱れる。\n沖に出てから、左右を決める。",
  //   author: "4年・〇〇",
  //   when: { dir: [290, 350], speed: [3, 10], months: [11, 12, 1, 2, 3] },
  //   visibility: "部内のみ",
  // },
];

const inRange = (v: number, [a, b]: [number, number]) => (a <= b ? v >= a && v <= b : v >= a || v <= b);

export function matchingNotes(day: Day): ClubNote[] {
  const S = summarize(day);
  const month = +day.key.slice(5, 7);
  return CLUB_NOTES.filter((n) => {
    const w = n.when;
    if (!w) return true;
    if (w.dir && !inRange(((S.mean % 360) + 360) % 360, w.dir)) return false;
    if (w.speed && !(S.smax >= w.speed[0] && S.smin <= w.speed[1])) return false;
    if (w.months && !w.months.includes(month)) return false;
    if (w.rain != null && w.rain !== (S.rainFrom != null)) return false;
    if (w.bigShift != null && w.bigShift !== S.big) return false;
    return true;
  });
}

export const conditionText = (day: Day) => {
  const S = summarize(day);
  return `${jpDir(S.mean)}の風 ${S.smin.toFixed(0)}–${S.smax.toFixed(0)} m/s`;
};
