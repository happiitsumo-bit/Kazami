// 予報にあわせた練習メニューの案（一般的な例）。部のコーチ・上級者のメニューがあれば、そちらを優先する。
import { summarize, type Day } from "./wind";

export type MenuBlock = { time: string; title: string; detail: string; why: string; tag: "warm" | "main" | "shift" | "safety" | "review" };
export type Menu = { theme: string; summary: string; blocks: MenuBlock[]; cautions: string[]; focus: string };

export function buildMenu(day: Day): Menu {
  const S = summarize(day);
  const smax = S.smax;
  const gust = S.gmax ?? 0;
  const level = smax < 3 ? "calm" : smax < 6.5 ? "moderate" : "strong";
  const blocks: MenuBlock[] = [];
  const cautions: string[] = [];
  let theme: string;
  let summary: string;

  blocks.push({
    time: "10:00〜10:30",
    title: "ウォームアップ：操作確認と、基準の風向のメモ",
    detail: "出艇したら、まず風上へ走って、左右のタックの方位を1回ずつメモする。風向の基準にする。",
    why: "この基準との差が、その日の「振れ」になる",
    tag: "warm",
  });

  if (level === "calm") {
    theme = "微風の日：操作の質と、風を探す";
    summary = `風は${S.smin.toFixed(0)}〜${S.smax.toFixed(0)} m/sと弱め。大きな動きより、細かい操作と、風の見つけ方を練習する日です。`;
    blocks.push(
      { time: "10:30〜11:30", title: "ローリングタック・ローリングジャイブ", detail: "ヒールを使って、船速を落とさずに回る。回った後の船速の戻りを数える。", why: "微風では、1回のタックのロスが大きい", tag: "main" },
      { time: "11:30〜12:30", title: "風を探す練習", detail: "水面の濃い帯やさざ波を見つけて、そこへ向かう。2艇で並走して、風を見つけた側が進むかを比べる。", why: "微風では、風のある所を走るだけで差が出る", tag: "main" },
      { time: "13:00〜14:30", title: "短い上下（200m）でレース形式", detail: "スタートから第1マークまで、風の変化を見ながら走る。ヘッダーで返す基準（5°）を試す。", why: "微風でも、振れを拾う判断は練習できる", tag: "main" },
    );
  } else if (level === "moderate") {
    theme = "基本の日：レース形式で組み立てる";
    summary = `風は${S.smin.toFixed(0)}〜${S.smax.toFixed(0)} m/sで、練習しやすい風です。上下のレース形式で、スタート・タック・マーク回航をまとめて練習する日です。`;
    blocks.push(
      { time: "10:30〜11:30", title: "スタート練習（3〜5本）", detail: "スタートライン付近で、位置取りと、スタートの瞬間の船速を合わせる。毎回、風向とラインの傾きを確認する。", why: "スタートで差がつくと、その後の振れの判断が活きる", tag: "main" },
      { time: "11:30〜12:30", title: "上下レース形式（200〜500m）", detail: "上り・下りを2〜3周。上りは、ヘッダーで返す基準（5°）で走り、返した回数を数える。", why: "基準を決めて走ると、判断の良し悪しを振り返れる", tag: "main" },
      { time: "13:00〜14:30", title: "マーク回航・タック・ジャイブ", detail: "マーク回航で、内側から回る・外側から回る、を両方試す。タックの回数と、船速の戻りを意識する。", why: "回航とタックの精度は、そのままタイムになる", tag: "main" },
    );
  } else {
    theme = "強風の日：体力・ダウンウィンド・安全";
    summary = `風は${S.smin.toFixed(0)}〜${S.smax.toFixed(0)} m/s（突風 最大 ${gust.toFixed(0)} m/s）で強めです。無理に上下レースを組まず、ハイクアウト、リーチング、ジャイブ、安全確認を中心にする日です。`;
    blocks.push(
      { time: "10:30〜11:30", title: "ハイクアウト・リーチング", detail: "安定した風で、ヒールを抑えて走る。ブローが来た瞬間のシートとハイクの合わせ方を、クルーと確認する。", why: "強風では、ブローへの反応が速いほど有利", tag: "main" },
      { time: "11:30〜12:30", title: "ジャイブ・ダウンウィンド", detail: "ダウンウィンドでの艇の安定と、ジャイブの手順を練習する。短縮コース（100〜200m）で回数を重ねる。", why: "強風では、ジャイブの失敗が転覆につながる", tag: "main" },
      { time: "13:00〜14:00", title: "安全確認：転覆復帰とレスキュー", detail: "本部船・レスキュー艇の位置を確認し、転覆復帰を1回試す。", why: "強風の日こそ、復帰の手順を体に入れる", tag: "safety" },
    );
    cautions.push("風が強く、ブローも大きい日です。無理をせず、早めの切り上げを決めておいてください。");
  }

  if (S.big && S.startH != null) {
    const t0 = Math.max(10, S.startH - 1);
    blocks.push({
      time: `${t0}:00〜${t0 + 1}:00`,
      title: `シフトゲーム：${S.startH}時ごろの${S.side}振れを確かめる`,
      detail: `予報では、${S.startH}時ごろから風が${S.side}へ約${Math.round(Math.abs(S.peak) / 5) * 5}°振れる。2艇（または2グループ）が、${S.side}海面と、反対側に分かれて上り、どちらが得をしたかを比べる。本部船は風向を3分ごとにメモする。`,
      why: "予報の振れを、実際に確かめる（答え合わせ）",
      tag: "shift",
    });
  } else {
    blocks.push({
      time: "12:30〜13:00",
      title: "小さな振れを拾う練習",
      detail: "大きな振れが出ない日。3分ごとに風向をメモして、振動的な振れの周期（何分おきか）を数える。",
      why: "振れの周期が分かれば、次の振れを予想できる",
      tag: "shift",
    });
  }

  blocks.push({
    time: "14:30〜15:00",
    title: "帰着 → 振り返り（10分）",
    detail: "今日の仮説（「海での見方」タブ）に対して、前ぶれが出たか、予報は当たったかを記録する。外れたときは、「どの前ぶれを見落としたか」を書く。",
    why: "外れた原因を残すことが、一番の学びになる",
    tag: "review",
  });

  if (S.rainFrom != null) cautions.push(`${S.rainFrom}時ごろから雨の予報です。雨雲・警報のタブで、雨雲の動きと雷の注意報を確認してください。雷の兆候があれば、すぐに帰着します。`);
  if (smax >= 10 || gust >= 12) cautions.push("風が非常に強い予報です。出艇を見合わせるかどうかを、コーチと相談して決めてください。");
  if (S.agree === "bad") cautions.push("モデルによって予報が大きく違います。出艇してから、実際の風を見て、メニューを入れ替えてください。");

  return {
    theme,
    summary,
    blocks,
    cautions,
    focus: S.big && S.startH != null ? `${S.startH}時ごろの${S.side}振れが、予報どおりに出るか` : "小さな振れの周期（何分おきか）",
  };
}
