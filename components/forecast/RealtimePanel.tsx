"use client";

// 「雨雲・警報」タブ：雨雲レーダー（実況と1時間先まで）・衛星の雲・警報／注意報
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Frame, Realtime } from "@/lib/realtime";

const CENTER = { lat: 32.884, lon: 129.84 }; // 練習エリア
const PX = 256;
type Mode = "radar" | "sat-true" | "sat-ir";

const tileXY = (lat: number, lon: number, z: number) => {
  const n = 2 ** z;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n };
};

const MODES: Record<Mode, { label: string; z: number; url: (f: Frame, z: number, x: number, y: number) => string; note: string }> = {
  radar: {
    label: "雨雲レーダー",
    z: 8,
    url: (f, z, x, y) => `https://www.jma.go.jp/bosai/jmatile/data/nowc/${f.base}/none/${f.valid}/surf/hrpns/${z}/${x}/${y}.png`,
    note: "降水ナウキャスト：5分ごとの実況と、1時間先までの予測。色が濃いほど雨が強い",
  },
  "sat-true": {
    label: "衛星（実画像）",
    z: 6,
    url: (f, z, x, y) => `https://www.jma.go.jp/bosai/himawari/data/satimg/${f.base}/jp/${f.valid}/REP/ETC/${z}/${x}/${y}.jpg`,
    note: "ひまわり：10分ごと。昼間は雲が白く、夜は暗くなる",
  },
  "sat-ir": {
    label: "衛星（赤外線）",
    z: 6,
    url: (f, z, x, y) => `https://www.jma.go.jp/bosai/himawari/data/satimg/${f.base}/jp/${f.valid}/B13/TBB/${z}/${x}/${y}.jpg`,
    note: "ひまわり：10分ごと。夜も見える。白いほど雲の高さが高い（発達した雲）",
  },
};

export default function RealtimePanel() {
  const [data, setData] = useState<Realtime | null>(null);
  const [err, setErr] = useState(false);
  const [mode, setMode] = useState<Mode>("radar");
  const [idx, setIdx] = useState<number | null>(null); // null = 最新の実況
  const [playing, setPlaying] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/realtime");
      if (!r.ok) throw new Error();
      setData((await r.json()) as Realtime);
      setErr(false);
    } catch {
      setErr(true);
    }
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, 120000);
    return () => clearInterval(id);
  }, [load]);

  const frames = useMemo(() => (data ? (mode === "radar" ? data.radar : data.sat) : []), [data, mode]);
  const nowIdx = useMemo(() => {
    let last = -1;
    frames.forEach((f, i) => f.kind === "past" && (last = i));
    return Math.max(0, last);
  }, [frames]);
  const cur = Math.min(idx ?? nowIdx, Math.max(0, frames.length - 1));
  const frame = frames[cur];

  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!playing || frames.length === 0) return;
    let i = cur;
    timer.current = window.setInterval(() => {
      i = i >= frames.length - 1 ? 0 : i + 1;
      setIdx(i);
    }, 650);
    return () => clearInterval(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, frames.length]);

  const m = MODES[mode];
  const c = tileXY(CENTER.lat, CENTER.lon, m.z);
  const x0 = Math.floor(c.x) - 1;
  const y0 = Math.floor(c.y) - 1;
  const markX = ((c.x - x0) / 3) * 100;
  const markY = ((c.y - y0) / 3) * 100;
  const baseZ = m.z;

  return (
    <section className="view">
      <div className="panel">
        <div className="ph">
          <h2>警報・注意報（練習エリアの周り）</h2>
          <p>気象庁{data?.reportedAt ? ` · 最新の発表 ${data.reportedAt.slice(5, 16).replace("T", " ")}` : ""}</p>
        </div>
        {!data ? (
          <p className="note">{err ? "読み込めませんでした。しばらくしてから開き直してください。" : "読み込み中…"}</p>
        ) : (
          <div className="warngrid">
            {data.warnings.map((a) => (
              <div key={a.area} className={`warncard${a.items.some((i) => i.sailing) ? " alert" : a.items.length ? " some" : ""}`}>
                <b>{a.area}</b>
                {a.items.length === 0 ? (
                  <span>発表なし</span>
                ) : (
                  <ul>
                    {a.items.map((i) => (
                      <li key={i.name} className={i.sailing ? "sail" : ""}>
                        {i.name}
                        <small>（{i.status}）</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="maphint" style={{ marginTop: 8 }}>
          強風・波浪・雷・濃霧の注意報や、暴風・波浪の警報は、出艇を見合わせる判断の材料にしてください。
        </p>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>雨雲と雲の動き</h2>
          <div className="seg2" role="group" aria-label="表示する情報">
            {(Object.keys(MODES) as Mode[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={mode === k}
                onClick={() => {
                  setMode(k);
                  setIdx(null);
                  setPlaying(false);
                }}
              >
                {MODES[k].label}
              </button>
            ))}
          </div>
        </div>
        <div className="rtmap" role="img" aria-label={`${m.label}（練習エリア周辺）`}>
          <div className="rtgrid" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
            {[0, 1, 2].flatMap((j) =>
              [0, 1, 2].map((i) => (
                <div key={`${i}-${j}`} className="rttile">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://cyberjapandata.gsi.go.jp/xyz/pale/${baseZ}/${x0 + i}/${y0 + j}.png`} alt="" width={PX} height={PX} loading="lazy" className={mode === "radar" ? "" : "dim"} />
                  {frame && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.url(frame, m.z, x0 + i, y0 + j)} alt="" width={PX} height={PX} className={mode === "radar" ? "ov" : "ov sat"} />
                  )}
                </div>
              )),
            )}
          </div>
          <span className="rtmark" style={{ left: `${markX}%`, top: `${markY}%` }} aria-label="練習エリア" />
          <span className="rtlabel" style={{ left: `${markX}%`, top: `${markY}%` }}>
            練習エリア
          </span>
        </div>
        <div className="rtctl">
          <button className="play" type="button" aria-label={playing ? "停止" : "再生"} onClick={() => setPlaying((v) => !v)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              {playing ? (
                <>
                  <rect x="2.5" y="2" width="3" height="10" fill="currentColor" />
                  <rect x="8.5" y="2" width="3" height="10" fill="currentColor" />
                </>
              ) : (
                <path d="M3 1.5 L12 7 L3 12.5Z" fill="currentColor" />
              )}
            </svg>
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={cur}
            aria-label="時刻"
            onChange={(e) => {
              setPlaying(false);
              setIdx(+e.target.value);
            }}
          />
          <span className="num rtlabel2">{frame ? frame.label : "–"}</span>
          <button type="button" className="chip" onClick={() => { setPlaying(false); setIdx(null); }}>
            最新に戻す
          </button>
        </div>
        <p className="maphint">{m.note}。出典：気象庁ホームページ（地図は国土地理院）。</p>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>見方</h2>
        </div>
        <ul className="legend2">
          <li>
            <b>雨雲が近づいているか</b>
            <span>実況のコマを再生して、雨雲が練習エリアに向かって動いているかを見ます。予測のコマで、1時間先までにかかるかが分かります。</span>
          </li>
          <li>
            <b>雲の動き</b>
            <span>衛星の画像を再生すると、雲がどちらへ動くかが分かります。西から白い帯が近づいていれば、前線が近づいています。</span>
          </li>
          <li>
            <b>注意すること</b>
            <span>雨雲の予測は、1時間先までの目安です。急に発達する雨雲は外れることがあります。空の様子も合わせて確認してください。</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
