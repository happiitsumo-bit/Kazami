# Mac のウィジェット

次の練習日の風の予測（風向・風速・振れ・1時間ごとの風）を、Mac のデスクトップに表示します。
どちらの方法も、アプリの `/api/widget` から予測を読みます。

```
https://（あなたの Vercel の URL）/api/widget?days=sat,sun
```

- `days=` に練習する曜日を入れる（`mon,tue,wed,thu,fri,sat,sun`、`土,日` のような日本語も可）。省略すると、環境変数 `PRACTICE_DAYS`、それも無ければ `sat,sun`
- `date=2026-12-13` のように日付を指定すると、その日の予測を返す
- 練習日の17時を過ぎると、次の練習日に切り替わる
- 予報は MSM の範囲（約3日先まで）。練習日がそれより先のときは、「まだ出ていません」の代わりに、**前日の予報の答え合わせ**（どう外れたか・考えられる原因・今後の見方）を表示する。練習日が3日以内に入ると、予測の表示に切り替わる

## 方法A：Übersicht（無料・Xcode 不要）
デスクトップに表示する方式です。

1. https://tracesof.net/uebersicht/ から Übersicht をダウンロードして起動
2. メニューバーのアイコン →「Open Widgets Folder」
3. `widget/ubersicht/kazami.widget` フォルダを、そこにコピー
4. `index.jsx` の `BASE_URL` を、自分の Vercel の URL に書き換えて保存（曜日も `DAYS` で変更）

## 方法B：通知センターのウィジェット（Xcode が必要）
Mac 標準の「ウィジェットを編集」から追加できる方式です。macOS 14（Sonoma）以降。

1. Xcode で「App」を新規作成（名前：Kazami、SwiftUI）
2. File → New → Target → **Widget Extension**（名前：KazamiWidget。「Include Configuration App Intent」は外す）
3. 自動で作られたウィジェットのコードを、`widget/macos/KazamiWidget.swift` に置き換える
4. `kazamiBaseURL` を自分の Vercel の URL に、`kazamiPracticeDays` を練習する曜日に書き換える
5. ウィジェットのターゲットの Signing & Capabilities で、**App Sandbox の「Outgoing Connections (Client)」にチェック**（無いと通信できない）
6. Run して、デスクトップを右クリック →「ウィジェットを編集」→ Kazami を追加

この環境では Xcode を動かせないので、Swift のコードはビルドを確認できていません。エラーが出たら、そのメッセージを教えてください。

## 補足
- `/widget` は、同じ内容を小さな画面で出すページです。Safari で開き、ファイル →「Dock に追加」で、アプリのように置けます（ウィジェットではありません）
- API は公開の気象データだけを返します（ログインなし）
