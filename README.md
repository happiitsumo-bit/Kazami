# Kazami 風読み

大村湾 南西部（琴海〜崎野沖）で練習する 470 チームのための風予報アプリ。

- 気象庁 MSM（2地点）・ECMWF IFS 9km・ICON の予報を、地図・1時間ごとの振れ・作戦メモで表示
- 予報と長崎空港の観測（METAR）を Supabase に毎時自動で保存（`supabase/migrations`）

## 構成

| 部分 | 使っているもの |
|---|---|
| 画面 | Next.js（App Router）→ Vercel |
| データ | Supabase（PostgreSQL）。pg_cron + pg_net で毎時 Open-Meteo と aviationweather.gov から取得 |

```
app/page.tsx                 Supabase から予報と観測を読む（サーバー側、10分ごとに作り直し）
lib/forecast.ts              DB のデータを画面用の形にそろえる
lib/wind.ts                  風向の計算、見出し・作戦メモを作るロジック（純粋な関数）
lib/terrain.ts               大村湾の標高データ・練習エリア・地名
lib/courses.ts               上下／アウター／インナーのコース形
lib/samples.ts               まだ実データがないタブのサンプル
components/KazamiApp.tsx     日付とタブの状態を持つ全体
components/Header.tsx
components/forecast/         「風の予報」タブ（WindMap / Verdict / HourStrip / PlanMemo / ModelDetails）
components/charts/LineChart.tsx
components/samples/          「似た日」「実測と答え合わせ」「レース振り返り」タブ
supabase/migrations/         テーブルと毎時の取得処理
```

## 画面のタブ

| タブ | 中身 |
|---|---|
| 風の予報 | 地図（航空写真・風の流れ・コース）、1時間ごとの風、作戦メモ |
| 天気図と理由 | 気象庁の天気図、周辺の気圧、「なぜこの風か」の自動解説、用語集 |
| 海での見方 | 選んだ日の仮説と前ぶれのチェック、練習メニュー案、部の知見（条件が合う日だけ）、時間帯・体感・雲・水面の見方、風の振れの測り方 |
| 雨雲・警報 | 気象庁の雨雲レーダー（1時間先まで）、衛星の雲、時津町・長与町・大村市・長崎市の警報・注意報 |
| 実測と答え合わせ | 前日18時の予報と長崎空港のアメダスの比較（実データ）：どう外れたか、考えられる原因と確かめ方、今後の見方、モデル別の誤差。かんたん記録と振れの記録はサンプル |
| 似た日／レース振り返り | まだサンプル |

## 練習日の予測（ウィジェット用 API）

`/api/widget?days=sat,sun` が、次の練習日の予測を JSON で返します。Mac のウィジェットは `widget/README.md` を見てください。
練習する曜日は、環境変数 `PRACTICE_DAYS`（例 `sat,sun`）でも決められます。

## 手元で動かす

```bash
cp .env.example .env.local   # 値を入れる
npm install
npm run dev
```

## Vercel に公開する

1. Vercel で「Add New → Project」→ このリポジトリを Import
2. Environment Variables に `SUPABASE_URL` と `SUPABASE_PUBLISHABLE_KEY` を入れる
3. Deploy

## 部のアカウントへ移すとき

1. GitHub: Settings → Transfer で部のアカウントへ
2. Supabase: 部のアカウントで新しいプロジェクトを作り、`supabase/migrations` の SQL を実行。貯めたデータは `forecast_latest` / `forecast_history` / `observation` を書き出して移す
3. Vercel: 部のアカウントで Import し直し、環境変数を新しい Supabase の値にする
