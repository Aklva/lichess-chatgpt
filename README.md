# Lichess の局面を ChatGPT に相談

Lichess の盤下で「質問」を押すと、選択中の局面と読み筋を含む日本語の質問文をコピーします。ChatGPT のチャットやプロジェクトに貼り付け、「自分は 3.Bc4 を考えたけど、何を見落としている？」などと追記して使えます。

**進行中の対人戦・通信戦・BOT アカウント戦には使わないでください。** 独立した解析盤や Study に手入力した局面の出所は判別できません。公式コンピュータと BOT アカウントの扱いは [Lichess のフェアプレー規定](https://lichess.org/page/fair-play)で確認できます。

## 導入と更新

1. Linux の Chrome には [Tampermonkey](https://www.tampermonkey.net/) を、Android の Firefox には [Firefox 用 Tampermonkey](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/) を導入します。Chrome 138 以降では拡張機能の詳細で「ユーザー スクリプトを許可する」を有効にします。[Tampermonkey の手順](https://www.tampermonkey.net/faq.php?q=Q209)
2. 両環境とも [dist/lichess-chatgpt.user.js](dist/lichess-chatgpt.user.js) の全文を使います。Tampermonkey で新規スクリプトを作り、ひな型を先頭の `// ==UserScript==` から始まるファイル全体で置き換えて保存します。
3. [解析盤](https://lichess.org/analysis) を再読み込みして、盤下の「ChatGPT に相談」を確認します。幅が狭いときは「その他」をタップして追加の操作を開きます。
4. 更新時は同じスクリプトを開いて新しい配布ファイルの全文で上書きし、保存後にページを再読み込みします。公開先や自動更新 URL は設定していません。独自のキー設定は更新時に再適用してください。

対象は Web 版の標準チェスと、標準ルールの途中局面開始です。公式 Android アプリでは動作しません。別の Stockfish、常駐サーバー、OpenAI API キーは不要です。

## 使い方

| 操作 | コピーされる内容 |
| --- | --- |
| 質問 | FEN、手番、取得できた直近最大 6 半手と評価・読み筋。脅威と候補手を発見する手掛かりを尋ねます。 |
| ヒント | FEN と、答えを伏せて一つだけ問いかけるよう求める固定文。評価・履歴・解答は含めません。 |
| 比較 | 現局面と複数の候補に対する相手の応手。合法な候補が 2 本未満ならコピーせずに案内します。 |
| 直前の手 | 選択した分岐の親と現在の FEN、実際の手、それぞれの評価と読み筋。親がないときは無効です。 |
| 棋譜 | 対象範囲、選択位置の手数と FEN、PGN。自由解析は選択経路、終了済み対局は元の本譜、Study は現在章の本譜が対象です。途中開始の SetUp と FEN を保持し、名前やコメント、リンクは除きます。 |

解析盤、終了済み棋譜、自習用 Study で上記の 5 操作が使えます。中継、解答を隠す章、対話形式の教材は対象外です。盤面の向きや候補手のプレビューに関係なく、選択した手を基準にします。

- **通常パズル** ではレートなしを推奨します。練習中と再挑戦中は「ヒント」のみです。解答表示後は「質問」「比較」「直前の手」「解析盤で開く」に切り替わります。画面で確認できた読み筋は各最大 10 半手で、評価は表示精度に丸められています。前局面の評価は取得しません。Storm、Racer、Streak は対象外です。
- **公式 AI 戦** では「質問」「ヒント」「解析盤で開く」が使えます。参加中の公式 AI 戦であることを構造化データから確認し、最新の確定局面を棋譜から復元します。過去の手を閲覧中、着手の確認中、手順が欠けた場合はコピーも転送もできません。観戦や種別不明の対局にはボタンを出しません。
- **解析盤で開く** は手動で別タブを開く操作です。FEN だけを渡します。元の対局 URL や対局参加用の ID は渡さず、以降の局面を自動追跡しません。

解析盤では Lichess のローカルまたはクラウドの評価を使い、取得できなければノードのサーバー解析を参照します。白視点で、正が白有利、負が黒有利です。100 cp を 1 ポーンとし、メイトは別に表示します。ノードに残っている数値は解析中か停止中かにかかわらず「保存済み」と明記します。候補は上位 3 本を各 12 半手まで出力し、列全体を同じ開始 FEN から検証します。合法でない列は除外し、省略と除外を区別して表示します。

## うまくいかないとき

- 評価がなくても「質問」を使えます。「比較」には解析盤でエンジンを有効にし、候補手を 2 本以上表示してください。スクリプトは解析設定を変更しません。
- 公式 AI 戦はページ読み込み時に初期データが必要です。棋譜表示を有効にし、ページを再読み込みして最新の手に戻ります。対局が終了したら Lichess 標準の解析盤から開き直してください。
- 取得できない場合は、自習用または終了済みの FEN・PGN を [解析盤](https://lichess.org/analysis) の盤下にある対応欄に貼り付けて読み込み、調べたい手を選びます。練習中のパズルでヒントが取得できない場合は解答を表示せず、そのまま練習を続けてください。
- コピーを確認できない場合は、表示された読み取り専用欄の「全選択」を押し、端末のコピー操作を使います。コピー中に局面が変わった場合、既に OS に渡した書き込みは取り消せません。再操作の案内が出たら新しい局面でコピーし直してください。

## 権限とショートカット

`https://lichess.org/*` が対象で、フレーム内では起動しません。`unsafeWindow` で解析盤を読み取り、[GM_setClipboard](https://www.tampermonkey.net/documentation.php?locale=en&q=GM_setClipboard) でテキストを書き込みます。クリップボードの読み取り、局面の永続保存、外部 API への通信、ChatGPT への送信、着手、盤上の描画は行いません。

PC のキー操作は既定でオフです。Tampermonkey のエディターで配布ファイル内の `var shortcuts = {};` を次のように編集すると、Ctrl + Alt + Shift + Q で質問、Ctrl + Alt + Shift + H でヒントをコピーできます。

```js
var shortcuts = { KeyQ: "ask", KeyH: "hint" };
```

値には `ask`、`hint`、`compare`、`previous`、`pgn`、`open` を指定できます。入力欄、IME 変換中、キーリピート、他の処理が既にキャンセルしたキーには反応しません。OS や他の拡張機能で未使用のキーを選んでください。

## 開発とテスト

Node.js 24 と npm を使います。配布用の JavaScript は TypeScript の strict チェック後に esbuild で生成します。[chess.js](https://github.com/jhlywa/chess.js) のライセンスは配布ファイル末尾に同梱しています。

```sh
npm ci
npm run build
npm test
CHROME_PATH=$(command -v google-chrome) npm run test:browser
```

ブラウザテストはインストール済みの Chrome を使い、配布ファイルを読み込みます。既定の場所の Chrome を使う場合は `CHROME_PATH` を省略できます。Lichess 宛てのリクエストはすべてテスト内で模擬 HTML に置き換えます。

### 参照した内部実装

2026 年 12 月 27 日 JST に [lila の 02340c5](https://github.com/lichess-org/lila/tree/02340c5ae95efcff9e995025961ededce2858599) を確認しました。公開 API ではないため、Lichess 側の変更で取得できなくなることがあります。

- [解析盤の初期化](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/ui/analyse/src/start.ts)で設定される `site.analysis` の選択経路を使います。[エンジン処理](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/ui/lib/src/ceval/protocol.ts)で白視点に変換済みの値は再反転しません。
- パズルのコントローラーはローカル変数です。[棋譜の各手のパス](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/ui/puzzle/src/view/tree.ts)をたどり、標準初期局面から選択手までを再生します。[解答後の表示](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/ui/puzzle/src/view/feedback.ts)を確認できるまで、解答用の操作を許可しません。
- 対局画面では [ページ初期化時に JSON が削除される](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/ui/site/src/asset.ts)ため、`document-start` で起動します。[参加者向けデータ](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/modules/round/src/main/JsonView.scala)の対局種別、相手の AI レベル、観戦・通信戦の有無などを確認します。同一ページと対局 ID を表示時・実行時に照合し、開始 FEN と[画面の全着手](https://github.com/lichess-org/lila/blob/02340c5ae95efcff9e995025961ededce2858599/ui/round/src/view/replay.ts)から局面を求めます。

### 検証結果

| 区分 | 環境と結果 |
| --- | --- |
| 自動・単体 | Node.js 24.22.3 で 15 件合格。FEN、白黒の手番、0 cp、正負のメイト、評価元の分離、不正な読み筋、分岐、途中開始と特殊手の PGN 再生、対局制限を確認。 |
| 自動・ブラウザ | WSL の NixOS、Linux 版 Chrome 159.0.8154.58 のヘッドレス実行で 7 件合格。模擬画面と Tampermonkey API の代替関数を使用。日本語・改行・FEN の貼り付け、幅 320px のタップと横幅、拒否時の全選択、画面遷移、パズル、AI 戦、禁止ケースを確認。 |
| PC 実機 | 未検証。Linux 版 Chrome から公開解析盤と通常パズルへのアクセスは確認画面で HTTP 403 となり、実サイトでの数値照合と Tampermonkey 経由の操作は未実施。Tampermonkey の版は未確認。 |
| Android 実機 | 未検証。接続端末がなく、Firefox、Tampermonkey の版と ChatGPT アプリへの貼り付けは未確認。 |

### 実機での確認手順

1. 各端末でブラウザと Tampermonkey の版を記録し、同じ配布ファイルを導入します。解析オフの初期局面で「質問」を押し、ChatGPT の入力欄に貼り付けます。日本語、改行、白番、盤下の FEN が一致することを確認します。送信は不要です。Android は縦画面で「その他」を開き、横スクロールせず押せることを確認します。
2. 解析盤で 1.e4 を選んで黒番にし、盤面を反転します。候補 1 本と複数本、ローカルとクラウドの表示で、評価の符号、深度、先頭手を照合します。0 cp や正負のメイトも確認します。数値は表示の丸めを考慮してください。
3. 1.e4 e5 と 1.e4 c5 に分け、後者の「直前の手」が 1... c5 になることを確認します。終了済み棋譜の本譜、自由解析の選択経路、Study の章を切り替え、「棋譜」の PGN を別の解析盤に読み込んで再生します。
4. [通常パズル](https://lichess.org/training)のレートなし練習で初回・再挑戦時にヒントの固定文と FEN だけが出ることを確認します。解答後の選択手と次問への切り替えも確認します。
5. 公式コンピュータとの標準チェスで、最新局面から開いた別タブが同じ FEN を示し、対局 ID を含まないことを確認します。禁止ケースは模擬データによる自動テストでのみ検証します。
