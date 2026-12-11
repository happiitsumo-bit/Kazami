"use client";

// 「海での見方」タブ：現地で風の振れを読む方法と、仮説の立て方
import { useMemo, useState } from "react";
import { CLOUDS, FEEL, MEASURE, METHOD, TIME_OF_DAY, WATER, buildHypotheses, type Clue, type Hypothesis } from "@/lib/field";
import { conditionText, matchingNotes } from "@/lib/club-notes";
import { buildMenu } from "@/lib/menu";
import type { Day } from "@/lib/wind";

export default function FieldGuide({ day, dayText }: { day: Day; dayText: string }) {
  const { list, focus } = useMemo(() => buildHypotheses(day), [day]);
  const menu = useMemo(() => buildMenu(day), [day]);
  const notes = useMemo(() => matchingNotes(day), [day]);

  return (
    <section className="view">
      <div className="panel">
        <div className="ph">
          <h2>{dayText}の仮説</h2>
          <p>予報から立てた仮説を、現地の前ぶれで確かめます</p>
        </div>
        <p className="note" style={{ marginBottom: 12 }}>
          予報は「だいたいこうなる」という予想です。海に出たら、雲・気温・水面を見て、予想が当たっているかを確かめます。前ぶれが出たら採用、出なければ仮説を見直します。
        </p>
        <div className="hypos">
          {list.map((h) => (
            <HypothesisCard key={`${day.key}-${h.key}`} h={h} />
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>{dayText}の練習メニュー案</h2>
          <p>一般的な例です。部のコーチのメニューを優先してください</p>
        </div>
        <p className="verdict2">{menu.theme}</p>
        <p className="note" style={{ marginBottom: 12 }}>{menu.summary}</p>
        {menu.cautions.map((c) => (
          <p key={c} className="menucaution">⚠ {c}</p>
        ))}
        <ol className="menu">
          {menu.blocks.map((b) => (
            <li key={b.time + b.title} className={`mb ${b.tag}`}>
              <span className="mt num">{b.time}</span>
              <div>
                <b>{b.title}</b>
                <p>{b.detail}</p>
                <p className="mwhy">
                  <span>ねらい</span>
                  {b.why}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <p className="note" style={{ marginTop: 12 }}>
          <b>今日、確かめること：</b>
          {menu.focus}
        </p>
      </div>

      <div className="panel">
        <div className="ph">
          <h2>部の知見（今日の条件に合うもの）</h2>
          <p>{conditionText(day)} の日</p>
        </div>
        {notes.length === 0 ? (
          <p className="note">
            この条件に合う、部の上級者の知見は、まだ登録されていません。<code>lib/club-notes.ts</code> に足すと、条件（風向・風速・月・雨・振れ）が合う日に、ここへ表示されます。
          </p>
        ) : (
          <div className="clubnotes">
            {notes.map((n) => (
              <article key={n.id} className="clubnote">
                <h3>{n.title}</h3>
                {n.body.split("\n").map((l) => (
                  <p key={l}>{l}</p>
                ))}
                <footer>
                  {n.author && <span>{n.author}</span>}
                  <span className="tag mid">{n.visibility}</span>
                </footer>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="ph">
          <h2>時間帯の見方</h2>
          <p>
            {focus ? `予報では${focus[0]}〜${focus[1]}時ごろに風が動きます（色のついた時間帯）` : "予報では、時間による大きな変化は出ていません"}
          </p>
        </div>
        <div className="timeline">
          {TIME_OF_DAY.map((t) => {
            const hit = !!focus && focus[0] < t.hours[1] && focus[1] > t.hours[0];
            return (
              <article key={t.key} className={`tod${hit ? " hit" : ""}`}>
                <h3>{t.label}</h3>
                <p>{t.text}</p>
                <p className="look">
                  <b>見ること</b>
                  {t.look}
                </p>
              </article>
            );
          })}
        </div>
      </div>

      <div className="grid3">
        <ClueTable title="体感・気温から" sub="肌で感じる変化" clues={FEEL} />
        <ClueTable title="雲から" sub="空を見上げて" clues={CLOUDS} />
        <ClueTable title="水面・岸から" sub="風上を見て" clues={WATER} />
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h2>風の振れを現地で測る</h2>
            <p>道具は、ハンドコンパスとメモだけ</p>
          </div>
          <ol className="steps">
            {MEASURE.map((m) => (
              <li key={m.title}>
                <b>{m.title}</b>
                <span>{m.text}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="panel">
          <div className="ph">
            <h2>仮説の立て方（5ステップ）</h2>
            <p>毎回同じ型でやると、上達が早くなります</p>
          </div>
          <ol className="steps numbered">
            {METHOD.map((m) => (
              <li key={m.step}>
                <i>{m.step}</i>
                <div>
                  <b>{m.title}</b>
                  <span>{m.text}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="panel">
        <p className="note">
          ここに書いてある向きや数値は、一般的な傾向をもとにした目安です。大村湾で実際にそうなるかは、記録を貯めて確かめていきます。雷、黒い雲底、急な冷たい風、強い雨のサインが見えたら、仮説より先に帰着を優先してください。
        </p>
      </div>
    </section>
  );
}

function HypothesisCard({ h }: { h: Hypothesis }) {
  const [on, setOn] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setOn((s) => ({ ...s, [k]: !s[k] }));
  const supported = h.signs.filter((s) => on[`s:${s}`]).length;
  const contra = h.against.filter((s) => on[`a:${s}`]).length;
  const need = Math.min(2, h.signs.length);
  const verdict =
    contra > 0
      ? { text: "仮説を見直す", cls: "bad", sub: "反対のサインが出ています。別の仮説を考えましょう。" }
      : supported >= need
        ? { text: "仮説を採用", cls: "good", sub: `前ぶれが${supported}つ出ています。行動に移ります。` }
        : { text: "まだ保留", cls: "mid", sub: `前ぶれは${supported}つ。あと${need - supported}つ出たら採用です。` };

  return (
    <article className="hypo">
      <header>
        <h3>{h.title}</h3>
        <span className={`tag num ${h.confidence === "高" ? "lo" : h.confidence === "中" ? "mid" : "hi"}`}>確度 {h.confidence}</span>
      </header>
      <p className="hstate">{h.statement}</p>
      <div className="hcols">
        <fieldset>
          <legend>出ていれば支持（現地でチェック）</legend>
          {h.signs.map((s) => (
            <label key={s} className="chk">
              <input type="checkbox" checked={!!on[`s:${s}`]} onChange={() => toggle(`s:${s}`)} />
              <span>{s}</span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>出たら仮説を見直す</legend>
          {h.against.map((s) => (
            <label key={s} className="chk against">
              <input type="checkbox" checked={!!on[`a:${s}`]} onChange={() => toggle(`a:${s}`)} />
              <span>{s}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className={`hverdict ${verdict.cls}`} aria-live="polite">
        <b>{verdict.text}</b>
        <span>{verdict.sub}</span>
      </div>
      <p className="haction">
        <b>行動</b>
        {h.action}
      </p>
    </article>
  );
}

function ClueTable({ title, sub, clues }: { title: string; sub: string; clues: Clue[] }) {
  return (
    <div className="panel">
      <div className="ph">
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      <ul className="clues">
        {clues.map((c) => (
          <li key={c.what}>
            <b>{c.what}</b>
            <span>{c.means}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
