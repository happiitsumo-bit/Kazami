import { loadForecast } from "@/lib/forecast";
import { loadVerification } from "@/lib/verify";
import { buildWidget, parseWeekdays } from "@/lib/practice";

// ウィジェットのような小さな表示。Mac の「Dock に追加」（Safari）や、他の画面への埋め込みに使える。
export const dynamic = "force-dynamic";
export const metadata = { title: "Kazami 練習日の風", robots: { index: false } };

type SP = Promise<{ days?: string; date?: string }>;

export default async function WidgetPage({ searchParams }: { searchParams: SP }) {
  const q = await searchParams;
  const fc = await loadForecast();
  const verification = await loadVerification().catch(() => null);
  const w = buildWidget(fc, {
    verification,
    weekdays: parseWeekdays(q.days ?? process.env.PRACTICE_DAYS),
    date: q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : undefined,
  });
  return (
    <main className="wdg">
      <meta httpEquiv="refresh" content="600" />
      {w.none ? (
        <>
          <div className="wdg-eyebrow">練習日（{w.schedule}）</div>
          <p className="wdg-none">{w.message}</p>
          {w.review && (
            <section className="wdg-review">
              <div className="wdg-eyebrow">{w.review.dateLabel}の答え合わせ</div>
              <p className="wdg-head">{w.review.verdict}</p>
              <ul>
                {w.review.causes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="wdg-eyebrow">今後の見方</div>
              <ul>
                {w.review.outlook.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="wdg-foot">{w.review.basis}</div>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="wdg-top">
            <div>
              <div className="wdg-eyebrow">
                {w.day.date} {w.day.rel} · 練習 10–15時
              </div>
              <div className="wdg-wind">
                <span className="wdg-arrow" style={{ transform: `rotate(${w.wind.dirDeg + 180}deg)` }} aria-hidden="true">
                  ↑
                </span>
                <b>{w.wind.dirJp}</b>
                <span className="wdg-deg">{w.wind.dirDeg}°</span>
                <span className="wdg-speed">
                  {w.wind.speedMin.toFixed(0)}–{w.wind.speedMax.toFixed(0)}
                  <small> m/s</small>
                </span>
              </div>
            </div>
            <span className={`wdg-level ${w.level}`}>{w.levelLabel}</span>
          </div>
          <p className="wdg-head">{w.headline}</p>
          {w.caution && <p className="wdg-caution">⚠ {w.caution}</p>}
          <ul className="wdg-hours">
            {w.hours.map((h) => (
              <li key={h.h}>
                <span>{h.h}:00</span>
                <b>
                  {h.dirDeg}° {h.dirJp}
                </b>
                <span>{h.speed.toFixed(1)} m/s</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="wdg-foot">予報 {w.fetched} 更新{w.none ? "" : ` · 確度 ${w.confidence}`}</div>
    </main>
  );
}
