"use client";

// 前日の予報の答え合わせ：どう外れたか・考えられる原因・確かめ方・今後の見方
import LineChart from "@/components/charts/LineChart";
import type { DayReport, Verification } from "@/lib/verify";
import { angDiff, circMean, norm } from "@/lib/wind";

const HOUR_TICKS = [6, 8, 10, 12, 14, 16, 18];
const hf = (h: number) => `${h}:00`;
const sign = (v: number) => (v > 0 ? "+" : "");

export default function VerificationPanel({ v }: { v: Verification | null }) {
  if (!v || !v.latest)
    return (
      <div className="panel">
        <div className="ph">
          <h2>前日の予報の答え合わせ</h2>
        </div>
        <p className="note">答え合わせに使うデータが、まだそろっていません。毎日18時の予報と、長崎空港の観測がたまると表示されます。</p>
      </div>
    );
  const r = v.latest;
  return (
    <>
      <div className="panel">
        <div className="ph">
          <h2>{r.dateLabel}の予報の答え合わせ</h2>
          <p>前日18時の予報と、長崎空港のアメダス（練習エリアから約9km）を比較</p>
        </div>
        <p className="verdict2">{r.verdict}</p>
        <div className="stats" style={{ marginBottom: 14 }}>
          <div className="stat">
            <div className="k">風速のずれ（予報−実測）</div>
            <div className="v num">
              {sign(r.spdBias)}
              {r.spdBias.toFixed(1)}
              <small> m/s</small>
            </div>
          </div>
          <div className="stat">
            <div className="k">風向のずれ（＋は右寄り）</div>
            <div className="v num">
              {r.dirBias == null ? "–" : `${sign(r.dirBias)}${r.dirBias}`}
              <small>{r.dirBias == null ? "" : "°"}</small>
            </div>
          </div>
          <div className="stat">
            <div className="k">午後の振れ（予報）</div>
            <div className="v num">
              {r.fcShift == null ? "–" : `${sign(r.fcShift)}${r.fcShift}`}
              <small>{r.fcShift == null ? "" : "°"}</small>
            </div>
          </div>
          <div className="stat">
            <div className="k">午後の振れ（実測）</div>
            <div className="v num">
              {r.obsShift == null ? "–" : `${sign(r.obsShift)}${r.obsShift}`}
              <small>{r.obsShift == null ? "" : "°"}</small>
            </div>
          </div>
        </div>
        <div className="grid2">
          <DirChart r={r} />
          <SpdChart r={r} />
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h2>どう外れたか：考えられる原因（仮説）</h2>
            <p>原因は推測です。「確かめ方」で調べます</p>
          </div>
          <ol className="causes">
            {r.causes.map((c, i) => (
              <li key={c.short}>
                <i>{i + 1}</i>
                <div>
                  <b>{c.short}</b>
                  <p>{c.text}</p>
                  <p className="check">
                    <span>確かめ方</span>
                    {c.check}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {r.stations.length > 0 && (
            <>
              <div className="eyebrow" style={{ margin: "14px 0 6px" }}>
                同じ日のアメダス3地点（10〜15時の平均）
              </div>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>観測点</th>
                      <th>風向</th>
                      <th>風速 m/s</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.stations.map((s) => (
                      <tr key={s.name}>
                        <td>{s.name}</td>
                        <td className="num">{s.dir == null ? "風弱く不定" : `${s.dir}°`}</td>
                        <td className="num">{s.speed.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {r.stationSpread != null && (
                <p className="note" style={{ marginTop: 8 }}>
                  3地点の風向の差は最大 {r.stationSpread}°。{r.stationSpread < 40 ? "そろっているので、大きな流れ（気圧配置）の影響が中心でした。" : "ばらけているので、地形などの局地的な影響が大きい日でした。"}
                </p>
              )}
            </>
          )}
        </div>

        <div className="panel">
          <div className="ph">
            <h2>今後の見方</h2>
            <p>{v.period}（{v.days}日分）の答え合わせから</p>
          </div>
          <ul className="outlook">
            {v.outlook.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="eyebrow" style={{ margin: "14px 0 6px" }}>
            風の強さ別の、風向の誤差（練習の時間帯）
          </div>
          <div className="tablewrap">
            <table>
              <tbody>
                {v.byWind.map((b) => (
                  <tr key={b.label}>
                    <td>{b.label}</td>
                    <td className="num">{b.dirMAE == null ? "データ不足" : `約${b.dirMAE}°`}</td>
                    <td className="num" style={{ color: "var(--ink-3)" }}>
                      {b.n}時間分
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>どのモデルがよく当たる？（直近14日）</h2>
          <p>長崎空港のアメダスと比べた、練習の時間帯（10〜15時）の誤差</p>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>予報</th>
                <th>風速の偏り m/s</th>
                <th>風速の誤差 m/s</th>
                <th>風向の偏り</th>
                <th>風向の誤差</th>
                <th>日数</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["rep", "練習エリアの代表値（MSM 2点）"],
                  ["msm_w", "MSM 琴海寄り"],
                  ["msm_e", "MSM 湾中央寄り"],
                  ["ecmwf", "ECMWF 9km"],
                  ["icon", "ICON"],
                ] as const
              ).map(([k, name]) => {
                const s = v.stats[k];
                return (
                  <tr key={k}>
                    <td>{name}</td>
                    <td className="num">
                      {sign(s.spdBias)}
                      {s.spdBias.toFixed(1)}
                    </td>
                    <td className="num">{s.spdMAE.toFixed(1)}</td>
                    <td className="num">{s.dirBias == null ? "–" : `${sign(s.dirBias)}${s.dirBias}°`}</td>
                    <td className="num">{s.dirMAE == null ? "–" : `${s.dirMAE}°`}</td>
                    <td className="num">{s.days}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="note" style={{ marginTop: 10 }}>
          偏りは「予報−実測」の平均（風向は＋が右寄り）、誤差は絶対値の平均です。比べているのは練習エリアの約9km東にある空港の観測なので、場所の違いによる差も含まれます。アメダスの風向は16方位（22.5°刻み）で、風が2 m/s未満の時間は風向の比較から外しています。
        </p>
      </div>
    </>
  );
}

function DirChart({ r }: { r: DayReport }) {
  const valid = [...r.fDir, ...r.oDir].filter((v): v is number => v != null && !Number.isNaN(v));
  const ref = circMean(valid);
  const U = (v: number) => ref + angDiff(v, ref);
  const all = valid.map(U);
  const lo = Math.floor((Math.min(...all) - 10) / 20) * 20;
  const hi = Math.ceil((Math.max(...all) + 10) / 20) * 20;
  const step = hi - lo > 120 ? 40 : 20;
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const f = r.hours.map((h, i) => [h, r.fDir[i]] as [number, number]).filter(([, v]) => !Number.isNaN(v)).map(([h, v]) => [h, U(v)] as [number, number]);
  const o = r.hours.map((h, i) => [h, r.oDir[i]] as [number, number | null]).filter((p): p is [number, number] => p[1] != null).map(([h, v]) => [h, U(v)] as [number, number]);
  return (
    <div>
      <div className="ph" style={{ margin: "0 0 6px" }}>
        <h2 style={{ fontSize: 14 }}>風向</h2>
        <div className="legend">
          <span>
            <i style={{ background: "var(--accent)" }} />
            前日18時の予報
          </span>
          <span>
            <i style={{ background: "var(--ink)" }} />
            実測
          </span>
        </div>
      </div>
      <LineChart
        label="風向の予報と実測"
        height={210}
        x={[6, 18]}
        y={[lo, hi]}
        xTicks={HOUR_TICKS}
        yTicks={ticks}
        xFormat={hf}
        yFormat={(t) => `${norm(t)}°`}
        shade={[[10, 15]]}
        series={[
          { pts: f, color: "var(--accent)", width: 2.5 },
          { pts: o, color: "var(--ink)", width: 1.5, dash: "3 3" },
        ]}
      >
        {({ x, y }) => (
          <g>
            {o.map(([h, v]) => (
              <circle key={h} cx={x(h)} cy={y(v)} r={3.5} style={{ fill: "var(--ink)" }} />
            ))}
          </g>
        )}
      </LineChart>
    </div>
  );
}

function SpdChart({ r }: { r: DayReport }) {
  const f = r.hours.map((h, i) => [h, r.fSpd[i]] as [number, number]).filter(([, v]) => !Number.isNaN(v));
  const o = r.hours.map((h, i) => [h, r.oSpd[i]] as [number, number | null]).filter((p): p is [number, number] => p[1] != null);
  const top = Math.max(4, Math.ceil((Math.max(...f.map((p) => p[1]), ...o.map((p) => p[1])) + 1) / 2) * 2);
  const ticks = Array.from({ length: top / 2 + 1 }, (_, i) => i * 2);
  return (
    <div>
      <div className="ph" style={{ margin: "0 0 6px" }}>
        <h2 style={{ fontSize: 14 }}>風速 m/s</h2>
      </div>
      <LineChart
        label="風速の予報と実測"
        height={210}
        x={[6, 18]}
        y={[0, top]}
        xTicks={HOUR_TICKS}
        yTicks={ticks}
        xFormat={hf}
        shade={[[10, 15]]}
        series={[
          { pts: f, color: "var(--accent)", width: 2.5 },
          { pts: o, color: "var(--ink)", width: 1.5, dash: "3 3" },
        ]}
      >
        {({ x, y }) => (
          <g>
            {o.map(([h, v]) => (
              <circle key={h} cx={x(h)} cy={y(v)} r={3.5} style={{ fill: "var(--ink)" }} />
            ))}
          </g>
        )}
      </LineChart>
    </div>
  );
}
