// Kazami：次の練習日の風の予測を、Mac のデスクトップに表示する（Übersicht 用）
// 使い方は widget/README.md を見てください。
import { css } from "uebersicht";

// ↓ あなたの Vercel の URL に置き換える（例: https://kazami-xxxx.vercel.app）
const BASE_URL = "https://YOUR-APP.vercel.app";
// 練習する曜日（mon,tue,wed,thu,fri,sat,sun をカンマでつなぐ）
const DAYS = "sat,sun";

export const refreshFrequency = 10 * 60 * 1000; // 10分ごとに更新

export const command = (dispatch) =>
  fetch(`${BASE_URL}/api/widget?days=${DAYS}`)
    .then((r) => r.json())
    .then((data) => dispatch({ type: "LOADED", data }))
    .catch((e) => dispatch({ type: "ERROR", error: String(e) }));

export const initialState = { data: null, error: null };

export const updateState = (event, previous) => {
  if (event.type === "LOADED") return { data: event.data, error: null };
  if (event.type === "ERROR") return { ...previous, error: event.error };
  return previous;
};

export const className = `
  left: 24px;
  top: 48px;
  font-family: -apple-system, "Hiragino Sans", sans-serif;
`;

const card = css`
  width: 300px;
  padding: 14px 16px;
  border-radius: 18px;
  color: #0f2233;
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(24px);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  @media (prefers-color-scheme: dark) {
    color: #e6eef4;
    background: rgba(18, 34, 48, 0.78);
  }
`;
const small = css`font-size: 11px; opacity: 0.65; letter-spacing: 0.04em;`;
const row = css`display: flex; align-items: baseline; gap: 8px; margin: 2px 0 6px;`;
const dir = css`font-size: 26px; font-weight: 800;`;
const speed = css`margin-left: auto; font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums;`;
const head = css`font-size: 13px; font-weight: 700; line-height: 1.5;`;
const warn = css`font-size: 12px; font-weight: 700; color: #c98a08; margin-top: 4px;`;
const hours = css`display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px;`;
const list = css`margin: 4px 0 0; padding-left: 16px; font-size: 12px; line-height: 1.5; opacity: 0.85;`;
const hour = css`
  text-align: center; font-size: 11px; padding: 5px 4px; border-radius: 10px;
  background: rgba(127, 127, 127, 0.14); font-variant-numeric: tabular-nums;
  b { display: block; font-size: 12px; }
`;

export const render = ({ data, error }) => {
  if (!data) return <div className={card}><div className={small}>{error ? `読み込めません：${error}` : "読み込み中…"}</div></div>;
  if (data.none) {
    const rv = data.review;
    return (
      <div className={card}>
        <div className={small}>練習日（{data.schedule}）</div>
        <div className={head}>{data.message}</div>
        {rv && (
          <div style={{ marginTop: 8, borderTop: "1px solid rgba(127,127,127,0.3)", paddingTop: 8 }}>
            <div className={small}>{rv.dateLabel}の答え合わせ</div>
            <div className={head}>{rv.verdict}</div>
            <ul className={list}>{rv.causes.map((c) => <li key={c}>{c}</li>)}</ul>
            <div className={small} style={{ marginTop: 6 }}>今後の見方</div>
            <ul className={list}>{rv.outlook.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        )}
      </div>
    );
  }
  const w = data.wind;
  return (
    <div className={card}>
      <div className={small}>{data.day.date} {data.day.rel} ・ 練習 10–15時</div>
      <div className={row}>
        <span style={{ display: "inline-block", transform: `rotate(${w.dirDeg + 180}deg)`, color: "#0b5fa5", fontSize: 20 }}>↑</span>
        <span className={dir}>{w.dirJp}</span>
        <span className={small}>{w.dirDeg}°</span>
        <span className={speed}>{Math.round(w.speedMin)}–{Math.round(w.speedMax)} <span className={small}>m/s</span></span>
      </div>
      <div className={head}>{data.headline}</div>
      {data.caution && <div className={warn}>⚠ {data.caution}</div>}
      <div className={hours}>
        {data.hours.map((h) => (
          <div key={h.h} className={hour}>{h.h}:00<b>{h.dirDeg}° {h.dirJp}</b>{h.speed.toFixed(1)} m/s</div>
        ))}
      </div>
      <div className={small} style={{ marginTop: 8 }}>予報 {data.fetched} 更新 ・ 確度 {data.confidence}</div>
    </div>
  );
};
