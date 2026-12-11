"use client";

// 「天気図と理由」タブ：気象庁の天気図・今日の理由・数値・用語の解説
import { useMemo, useState } from "react";
import LineChart from "@/components/charts/LineChart";
import { GLOSSARY, termByKey } from "@/lib/glossary";
import { pickChart, type Chart } from "@/lib/weathermap";
import { buildWhy, synoptic, type Tone } from "@/lib/why";
import { HOURS, STRIP_HOURS, compass, idx, jpDir, norm, type Day } from "@/lib/wind";

const TONE: Record<Tone, string> = { good: "var(--right)", warn: "var(--warn)", info: "var(--accent)" };
const HOUR_TICKS = [6, 8, 10, 12, 14, 16, 18];
const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "–");

export default function WeatherWhy({ day, dayText, charts }: { day: Day; dayText: string; charts: Chart[] }) {
  const why = useMemo(() => buildWhy(day), [day]);
  const syn = useMemo(() => synoptic(day), [day]);
  const defaultChart = pickChart(charts, day.key);
  const [picked, setPicked] = useState<string | null>(null);
  const chart = charts.find((c) => c.url === picked) ?? defaultChart;
  const E = day.raw.ext;

  return (
    <section className="view">
      <div className="panel">
        <div className="ph">
          <h2>{dayText}の流れ</h2>
          <p>予報データから自動で作成した、風が決まる理由のまとめ</p>
        </div>
        <ul className="story">
          {why.story.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      <div className="grid2 whytop">
        <div className="panel">
          <div className="ph">
            <h2>天気図（気象庁）</h2>
            <p>高気圧・低気圧・前線と等圧線</p>
          </div>
          {charts.length === 0 ? (
            <p className="note">天気図を読み込めませんでした。しばらくしてから開き直してください。</p>
          ) : (
            <>
              <div className="chips" role="group" aria-label="天気図の時刻">
                {charts.map((c) => (
                  <button key={c.url} type="button" className="chip" aria-pressed={chart?.url === c.url} onClick={() => setPicked(c.url)}>
                    {c.label}
                  </button>
                ))}
              </div>
              {chart && (
                <figure className="chartfig">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={chart.url} alt={`${chart.label}の地上天気図`} width={600} height={581} loading="lazy" />
                  <figcaption>
                    出典：
                    <a href="https://www.jma.go.jp/bosai/weather_map/" target="_blank" rel="noopener noreferrer">
                      気象庁ホームページ（地上天気図）
                    </a>
                    {day.key !== chart.validJst.slice(0, 10) && <span className="warnline">　選んだ日の天気図はまだないので、近い時刻のものを表示しています</span>}
                  </figcaption>
                </figure>
              )}
            </>
          )}
        </div>

        <div className="panel">
          <div className="ph">
            <h2>天気図の読み方</h2>
            <p>はじめての人向け</p>
          </div>
          <ul className="legend2">
            <li>
              <b>高・低</b>
              <span>高気圧（高）は晴れやすく、低気圧（低）は雲や雨が出やすい。数字は中心の気圧（hPa）。</span>
            </li>
            <li>
              <b>細い線（等圧線）</b>
              <span>気圧が同じ場所をつないだ線で、4hPaごと。線が混んでいる所ほど風が強い。</span>
            </li>
            <li>
              <b>
                <svg width="38" height="14" viewBox="0 0 38 14" aria-hidden="true">
                  <path d="M1 12 H37" stroke="#2457d6" strokeWidth="2" />
                  <path d="M8 12 L12 5 L16 12Z M22 12 L26 5 L30 12Z" fill="#2457d6" />
                </svg>
                寒冷前線
              </b>
              <span>通ると風向が急に北西寄りに変わり、風が強まる。気温が下がり、にわか雨も。</span>
            </li>
            <li>
              <b>
                <svg width="38" height="14" viewBox="0 0 38 14" aria-hidden="true">
                  <path d="M1 12 H37" stroke="#d6243a" strokeWidth="2" />
                  <path d="M8 12 A4 4 0 0 1 16 12Z M22 12 A4 4 0 0 1 30 12Z" fill="#d6243a" />
                </svg>
                温暖前線
              </b>
              <span>近づくと雲が厚くなって雨になりやすい。通った後は南寄りの風で気温が上がる。</span>
            </li>
            <li>
              <b>矢印と km/h</b>
              <span>高気圧や低気圧が動く向きと速さ。</span>
            </li>
          </ul>
          <p className="note">天気図で見るのは「どこに高低があるか」と「前線がいつ来るか」の2つ。前線が練習エリア（九州の西）を通る時間に、風向が変わります。</p>
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>今日の理由</h2>
          <p>各項目の「しくみ」を開くと、なぜそうなるのかが分かります</p>
        </div>
        <div className="whygrid">
          {why.items.map((it) => {
            const term = termByKey(it.term);
            return (
              <article key={it.key} className="whycard" style={{ ["--tone" as string]: TONE[it.tone] }}>
                <header>
                  <span className="whyicon">{it.icon}</span>
                  <h3>{it.title}</h3>
                </header>
                <p className="whystatus">{it.status}</p>
                <p className="whytext">{it.text}</p>
                {term && (
                  <details className="whyterm">
                    <summary>しくみ：{term.title}</summary>
                    {term.body.map((b) => (
                      <p key={b}>{b}</p>
                    ))}
                    {term.tip && <p className="tip">覚え方：{term.tip}</p>}
                  </details>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h2>周辺の気圧（約200km 北・南・東・西）</h2>
            <p>差が大きいほど、風は強くなる</p>
          </div>
          {E.reg ? (
            <>
              <PressureChart day={day} />
              {syn && (
                <p className="note" style={{ marginTop: 10 }}>
                  練習時間帯の平均：北 {fmt(syn.pN)} / 南 {fmt(syn.pS)} / 東 {fmt(syn.pE)} / 西 {fmt(syn.pW)} hPa。
                  最大の差は<b> 約{fmt(syn.gradient)} hPa（400kmあたり）</b>。ここから見積もった海上の風は
                  <b> {jpDir(syn.surfFrom)}（{Math.round(syn.surfFrom)}°）から約{fmt(syn.surfSpeed, 0)} m/s</b>。
                  あくまで大きな流れだけから見た目安です。
                </p>
              )}
            </>
          ) : (
            <p className="note">周辺の気圧データを貯め始めたばかりです。予報が更新されると表示されます。</p>
          )}
        </div>

        <div className="panel">
          <div className="ph">
            <h2>練習エリアの気象（1時間ごと）</h2>
            <p>MSM 2地点の平均</p>
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>時刻</th>
                  <th>風向</th>
                  <th>気圧 hPa</th>
                  <th>気温 ℃</th>
                  <th>雲 低/中/高 %</th>
                  <th>日射 W/m²</th>
                  <th>降水 mm</th>
                  <th>湿度 %</th>
                  <th>上空の風（約760m）</th>
                </tr>
              </thead>
              <tbody>
                {STRIP_HOURS.map((h) => {
                  const i = idx(h);
                  const d = day.best.dir[i];
                  return (
                    <tr key={h}>
                      <td className="num">{h}:00</td>
                      <td className="num">
                        {Math.round(norm(d))}° {compass(d)}
                      </td>
                      <td className="num">{fmt(E.pressure[i])}</td>
                      <td className="num">{fmt(E.temp[i])}</td>
                      <td className="num">
                        {fmt(E.cloudLow[i], 0)}/{fmt(E.cloudMid[i], 0)}/{fmt(E.cloudHigh[i], 0)}
                      </td>
                      <td className="num">{fmt(E.radiation[i], 0)}</td>
                      <td className="num">{fmt(E.precip[i])}</td>
                      <td className="num">{fmt(E.humidity[i], 0)}</td>
                      <td className="num">
                        {Number.isFinite(E.w925.dir[i]) ? `${Math.round(E.w925.dir[i])}° ${fmt(E.w925.spd[i])} m/s` : "–"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>しくみと用語</h2>
          <p>風を読むための基本</p>
        </div>
        <div className="glossary">
          {GLOSSARY.map((t) => (
            <details key={t.key} className="gterm">
              <summary>
                <b>{t.title}</b>
                <span>{t.summary}</span>
              </summary>
              {t.body.map((b) => (
                <p key={b}>{b}</p>
              ))}
              {t.tip && <p className="tip">覚え方：{t.tip}</p>}
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function PressureChart({ day }: { day: Day }) {
  const E = day.raw.ext;
  const reg = E.reg!;
  const lines = [
    { name: "練習エリア", v: E.pressure, color: "var(--accent)", w: 3 },
    { name: "北", v: reg.n, color: "var(--msm)", w: 1.6 },
    { name: "南", v: reg.s, color: "var(--icon)", w: 1.6 },
    { name: "東", v: reg.e, color: "var(--ecmwf)", w: 1.6 },
    { name: "西", v: reg.w, color: "var(--left)", w: 1.6 },
  ];
  const all = lines.flatMap((l) => l.v).filter(Number.isFinite);
  const lo = Math.floor(Math.min(...all) - 1);
  const hi = Math.ceil(Math.max(...all) + 1);
  const step = hi - lo > 12 ? 4 : 2;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  return (
    <>
      <div className="legend" style={{ marginBottom: 6 }}>
        {lines.map((l) => (
          <span key={l.name}>
            <i style={{ background: l.color }} />
            {l.name}
          </span>
        ))}
      </div>
      <LineChart
        label="周辺の気圧"
        height={220}
        x={[6, 18]}
        y={[lo, hi]}
        xTicks={HOUR_TICKS}
        yTicks={ticks}
        xFormat={(h) => `${h}:00`}
        shade={[[10, 15]]}
        series={lines.map((l) => ({ pts: HOURS.map((h, i) => [h, l.v[i]] as [number, number]), color: l.color, width: l.w }))}
      />
    </>
  );
}
