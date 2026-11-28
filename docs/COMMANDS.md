# Available Commands (EN/JA)

This document summarizes commands currently available in this runtime.
このドキュメントは、現時点でこのランタイムで利用できるコマンドをまとめたものです。

## Command Invocation / 呼び出し形式

- EN: Runtime command IR is `{ op: "<command>", args: { ... } }`.
- JA: ランタイムのコマンドIRは `{ op: "<command>", args: { ... } }` です。

- EN: Parser supports both inline and JSON-block command syntax.
- JA: パーサーはインライン構文とJSONコードブロック構文の両方をサポートします。

- EN: Inside labels, `@char kuu base^=characters/Kuu/Kuu.png` invokes `overlay`, and
  `@blink kuu eye^=true` invokes `blink`. These shortcuts use the existing plugins and asset loader.
  See [Scenario Tag Reference](./SCENARIO_TAGS.md) for path validation and syntax.
- JA: ラベル内で`@char kuu base^=characters/Kuu/Kuu.png`は`overlay`、`@blink kuu eye^=true`は
  `blink`を呼び出します。既存のプラグインと素材読み込みを利用します。
  パスの検証と書式の詳細は[シナリオタグリファレンス](./SCENARIO_TAGS.md)を参照してください。

- EN: `@hide kuu` invokes `hide` with `{ "characterId": "kuu" }`. It removes the character box
  together with every eye, lip, and other child part. A missing target is a no-op; other characters,
  backgrounds, and dialogue remain. Additional arguments are rejected.
- JA: `@hide kuu`は`{ "characterId": "kuu" }`を指定して`hide`を呼び出し、
  キャラクターの箱と目・口など全ての子パーツをまとめて削除します。
  対象がなくても進行し、他のキャラクター・背景・台詞は残します。追加引数は拒否します。

- EN: `@clear mid` invokes `clear` with `{ "layer": "mid" }`. Only `bg`, `mid`, and `fg` are
  allowed. It clears all contents of that layer, including character parts and decorations, while
  preserving other layers, dialogue, and audio. Empty layers are a no-op; additional arguments are
  rejected.
- JA:
  `@clear mid`は`{ "layer": "mid" }`を指定して`clear`を呼び出します。対象は`bg`・`mid`・`fg`だけです。
  対象レイヤー内のキャラクターパーツ・装飾を全て消し、他のレイヤー・台詞・音声は残します。
  空のレイヤーでも進行し、追加引数は拒否します。

### Parser Syntax / パーサー構文

- Inline:
  - EN: `{{ @opName key1="value1" key2="value2" }}`
  - JA: `{{ @opName key1="value1" key2="value2" }}`
  - EN: Inline args are parsed as strings.
  - JA: インライン引数は文字列として解釈されます。

- JSON code block:
  - EN:
    ````text
    ```fcore:opName
    {"nested":{"x":1},"arr":[1,2,3]}
    ```
    ````
  - JA:
    ````text
    ```fcore:opName
    {"nested":{"x":1},"arr":[1,2,3]}
    ```
    ````
  - EN: Block body is parsed by `JSON.parse` and must be a top-level object.
  - JA: ブロック本体は `JSON.parse` で解釈され、トップレベルはオブジェクトである必要があります。

## Public Commands / 公開コマンド一覧

| Command   | Required Args                                      | Behavior (EN)                                                                   | 機能 (JA)                                                                                |
| --------- | -------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `say`     | `text: string`                                     | Stores text into `last_say`; appends text node when non-blank; requests `next`. | テキストを `last_say` に保存し、非空白ならテキストノードを描画して `next` を要求します。 |
| `choice`  | `to: string`                                       | Requests `jump(to)`.                                                            | `jump(to)` を要求します。                                                                |
| `set`     | `target: string`, `expression: string`             | Evaluates safe expression and writes result to `target`, then requests `next`.  | 安全式を評価して `target` に代入し、`next` を要求します。                                |
| `asset`   | `type: "bg" \| "mid" \| "fg"`, `src: string`       | Clears target layer and appends an `img` render node.                           | 対象レイヤーをクリアして `img` ノードを描画します。                                      |
| `overlay` | `characterId`, `parts`                             | Upserts a character box and image parts.                                        | キャラクターの箱と画像パーツを作成・更新します。                                         |
| `blink`   | `characterId`, `part`, `enabled`                   | Toggles the blink animation class on a character part.                          | キャラクターパーツの瞬きアニメーションクラスを付け外しします。                           |
| `hide`    | `characterId: string`                              | Removes the character box and all child parts; requests `next` even if absent.  | キャラクターの箱と全ての子パーツを削除します。対象がなくても `next` を要求します。       |
| `clear`   | `layer: "bg" \| "mid" \| "fg"`                     | Clears the selected layer's contents, then requests `next`.                     | 指定レイヤー内の全パーツ・装飾を消去して `next` を要求します。                           |
| `effect`  | `type: "shake" \| "color"`, `targetId`, `value`    | Emits `UpdateCSSVar` commands for visual effects.                               | 演出用の `UpdateCSSVar` コマンドを発行します。                                           |
| `menu`    | `choices: Array<{ text: string; to: string }>`     | Renders buttons and `suspend`s until input arrives, then `jump`s by input.      | ボタンを描画して `suspend` し、入力受領後に入力値で `jump` します。                      |
| `wait`    | `target: "time" \| "animation"`, `timeout: number` | Suspends scenario progression until a condition completes or timeout elapses.   | 条件成立またはタイムアウトまでシナリオ進行を一時停止します。                             |

## `say` structured text / sayの構造化本文

````text
```fcore:say
{
  "text": "東京都品川区へ。",
  "segments": [{ "text": "東京都品川区", "ruby": "とうきょうとしながわく" }, { "text": "へ。" }],
  "style": "whisper",
  "position": { "x": 50, "y": 75 },
  "intervalMs": 30
}
```
````

- EN: Optional `segments` supplies literal base text and ruby readings. Its joined base text must
  equal `text`; only `text` and optional `ruby` keys are accepted per segment. The same validator is
  used by the plugin Context, saved RenderCommands, and Renderer. Ordinary dialogue supports the
  shorthand `|東京都品川区《とうきょうとしながわく》`; explicit `say.text` alone is always literal.
- JA: 任意の`segments`に本文とルビの読みを指定できます。本文の連結結果は`text`と一致させ、
  各セグメントの項目は`text`と任意の`ruby`だけです。プラグインContext・保存描画命令・Rendererで
  同じ検証を使います。通常の台詞行では`|東京都品川区《とうきょうとしながわく》`と書けますが、明示的な`say.text`単独は常に文字として扱います。

- EN: `last_say` stores plain base text; `last_say_segments` stores validated segments as a JSON
  string or `null` for unstructured lines. Host restores the last line using both. Blank
  unstructured text keeps the existing behavior: update variables and advance without rendering.
- JA: `last_say`はルビ記号のない本文、`last_say_segments`は検証済みセグメントのJSON文字列
  （通常の台詞では`null`）を保持します。Hostは両方から最後の台詞を復元します。
  空白だけの通常の台詞は従来どおり、変数を更新して描画せず進みます。

- EN: Optional `style` accepts only `normal`, `whisper`, or `shout`. The plugin maps these values to
  fixed Renderer classes and saves the selection in `last_say_style` for last-line restoration. A
  plain following line clears the selection. Unknown styles fail before state changes.
- JA: 任意の`style`は`normal`・`whisper`・`shout`のみ受け付けます。固定のRendererクラスへ変換し、
  最終台詞の復元用に`last_say_style`へ保存します。次の通常の台詞では指定を解除します。
  未知のスタイルは状態変更前に拒否します。

- EN: Optional `position: { x, y }` requires a named style. Both fields are finite numbers from
  0–100, interpreted as the say span's center in percent of the message layer. Extra fields, CSS
  expressions, and out-of-range values are rejected. `last_say_position` stores the validated
  coordinates for last-line restoration; malformed saved values are ignored.
- JA: 任意の`position: { x, y }`には名前付き`style`も必要です。両項目とも0〜100の有限数値で、
  メッセージ層内のsay spanの中心位置を百分率で表します。余分な項目・CSS式・範囲外は拒否します。
  `last_say_position`へ検証済み座標を保存し、復元時に不正な値は無視します。

- EN: Optional `intervalMs` is an integer 0–1000, independent of `style`. The plugin emits
  `textReveal: { intervalMs }` on its text command. Invalid values fail before dispatch/state
  changes. Omitted/zero displays immediately. No cursor or timer is stored: last-line and
  suspended-command restoration both display complete text. Official Host advance operations reveal
  before advancing.
- JA: 任意の`intervalMs`は0〜1000の整数で、`style`なしでも使えます。描画命令に
  `textReveal: { intervalMs }`を付け、無効値は描画・状態変更前に拒否します。省略・0は即時表示です。
  カーソル・タイマーは保存せず、最後の台詞も中断描画命令も復元時は全文表示します。
  公式Hostの進行操作は、文字送り中なら先に全文を表示します。

Limits and rendering details: [Ruby syntax](./SCENARIO_TAGS.md#ruby-text--ルビ),
[CSS contract](./CSS_ARCHITECTURE.md#text-and-ruby--本文とルビ).

## `fcore:wait` / 待機コマンド

シナリオの進行を一時停止し、指定した条件が満たされるか、タイムアウトに到達するまで待機します。

### 記述例

````text
```fcore:wait
{
  "target": "animation",
  "characterId": "kuu",
  "part": "base",
  "timeout": 1000
}
```
````

### パラメータ

- `target` (必須): 待機対象。
  - `"time"`: 純粋な時間経過。
  - `"animation"`: 対象ノードのアニメーション/トランジション完了。
- `timeout` (必須): 最大待機時間（ミリ秒）。無限待機によるフリーズを防ぐため必須。
- `characterId` (任意): `target` が `"animation"` の場合、対象キャラクターIDを指定。
- `part` (任意): `target` が `"animation"` の場合、対象パーツ名を指定。`characterId`
  と組み合わせて安全な Renderer セレクタに変換されます。
- `targetId` (非推奨): 旧式のDOM要素ID指定。互換性のため受け付けますが、新規シナリオでは
  `characterId` と `part` を使用してください。

### 現在の制限事項（未対応機能のフォールバック）

現在のバージョンでは、`target` として `"audio"` および `"click"` は未対応です。
これらが指定された場合、エンジンは**コンソールに警告を出力した上で、待機を行わずに即座に次のシナリオ行へスキップ（進行）**します。
将来のアップデートで正式実装された際、この挙動は「対象が完了するまで正しく待機する」ように変更されるため、現時点でのシナリオ記述時には注意してください。

## Render Commands / 描画コマンド

- EN: `ui.dispatch` accepts:
  - `AppendNode { parentId, nodeId, tag, text?, src?, className?, onClickInput?, cssVars? }`
  - `UpsertNode { parentId, nodeId, tag, text?, src?, className?, onClickInput?, cssVars? }`
  - `RemoveNode { nodeId }`
  - `UpdateNodeSrc { nodeId, src }`
  - `ToggleClass { nodeId, className, force }`
  - `UpdateCSSVar { targetId, vars }`
  - `UpdateCSSVars { nodeId, cssVars }`
  - `ClearSubtree { targetId }`
- JA: `ui.dispatch` が受け付ける型:
  - `AppendNode { parentId, nodeId, tag, text?, src?, className?, onClickInput?, cssVars? }`
  - `UpsertNode { parentId, nodeId, tag, text?, src?, className?, onClickInput?, cssVars? }`
  - `RemoveNode { nodeId }`
  - `UpdateNodeSrc { nodeId, src }`
  - `ToggleClass { nodeId, className, force }`
  - `UpdateCSSVar { targetId, vars }`
  - `UpdateCSSVars { nodeId, cssVars }`
  - `ClearSubtree { targetId }`

## Scenario Directive (`@release`) / シナリオディレクティブ（`@release`）

- EN: `@release` is parsed in parser/session layer and does not execute as a worker plugin.
- JA: `@release` は parser/session 層で処理され、Worker プラグインとしては実行されません。

- EN: Syntax example: `@release bg.jpg fg.png`.
- JA: 構文例: `@release bg.jpg fg.png`。

- EN: Limits: max `32` ids and max `4096` bytes for serialized args.
- JA: 制限: ID は最大 `32` 件、シリアライズ後引数サイズは最大 `4096` バイトです。

- EN: IDs are validated with strict asset-id rules (reject `..`, `\\`, schemes like `http:`, `//`,
  control chars, and invalid characters) at parse time.
- JA: ID は厳格なアセットID検証（`..`、`\\`、`http:`
  のようなスキーム、`//`、制御文字、不正文字）により パース時に拒否されます。

## `set` Expression Rules / `set` の式ルール

- EN: Format must be exactly `<left> <operator> <right>` (3 tokens).
- JA: 形式は厳密に `<left> <operator> <right>`（3トークン）です。

- EN: Only `^`-prefixed operators are allowed.
- JA: 演算子は `^` プレフィックス付きのみ許可されます。

- EN: Raw operators (`+ - * / = > < ...`) are rejected.
- JA: 生演算子（`+ - * / = > < ...`）は拒否されます。

### Supported Operators / 対応演算子

| Operator | Meaning (EN)                             | 意味 (JA)                   |
| -------- | ---------------------------------------- | --------------------------- |
| `^+`     | numeric addition or string concatenation | 数値加算または文字列結合    |
| `^-`     | numeric subtraction                      | 数値減算                    |
| `^*`     | numeric multiplication                   | 数値乗算                    |
| `^/`     | numeric division (rejects divisor `0`)   | 数値除算（分母 `0` は拒否） |
| `^=`     | strict equality                          | 厳密一致比較                |
| `^!=`    | strict inequality                        | 厳密不一致比較              |
| `^>`     | greater-than (numeric)                   | 数値の大なり比較            |
| `^<`     | less-than (numeric)                      | 数値の小なり比較            |
| `^>=`    | greater-or-equal (numeric)               | 数値の以上比較              |
| `^<=`    | less-or-equal (numeric)                  | 数値の以下比較              |

## Plugin Context Surface / プラグインに渡るContext

- EN: Plugins receive `vars`, `ui.dispatch`, `jump`, `next`, `suspend`.
- JA: プラグインへ渡されるのは `vars`、`ui.dispatch`、`jump`、`next`、`suspend` です。

- EN: No `Deno`, filesystem, or network capability is exposed via context.
- JA: `context` 経由で `Deno`・ファイルシステム・ネットワーク機能は提供されません。

- EN: Variables with `_` prefix are reserved and blocked from plugin writes.
- JA: `_` で始まる変数は予約領域で、プラグインから書き込めません。

- EN: Flow actions are exclusive: only one of `jump`, `next`, `suspend` is allowed per command.
- JA: 進行操作は排他制御で、1実行あたり `jump` / `next` / `suspend` のいずれか1つのみ許可されます。

## Runtime Notes / 実行時補足

- EN: Execution uses a resident Worker host (not per-command Worker spawn).
- JA: 実行は常駐Workerホスト方式で行われます（コマンドごとのWorker再生成ではありません）。

- EN: Deno runtime launches Worker with `deno: { permissions: "none" }`; browser/Tauri frontend uses
  browser Worker sandbox.
- JA: Deno実行時はWorkerを `deno: { permissions: "none" }` で起動し、ブラウザ/Tauri側では
  ブラウザWorkerサンドボックスを使用します。

- EN: Plugin source integrity is validated against signed manifest hashes.
- JA: プラグインソース整合性は署名付きマニフェストのハッシュで検証されます。

- EN: Payload size limits are enforced for request/response objects.
- JA: リクエスト/レスポンスのペイロードサイズ制限が適用されます。

- EN: Worker execution timeout default is `2000ms`.
- JA: Worker 実行タイムアウトのデフォルト値は `2000ms` です。

## Host Startup Commands / ホスト起動コマンド

- Deno demo host:
  - EN: `deno task demo:serve`
  - JA: `deno task demo:serve`

- Browser dev host (Vite):
  - EN: `npm run dev`
  - JA: `npm run dev`

- Tauri desktop host:
  - EN: `npm run tauri:dev`
  - JA: `npm run tauri:dev`

## `say.box` / 台詞の背景枠

- Optional `box: "none" | "fit" | "main"`, independent of style. Default: none. Unknown values fail
  before dispatch/state mutation. Main cannot be combined with position.
- 任意の`box`は`none`・`fit`・`main`。styleなしの明示JSONでも利用可能。
  不正値、mainとpositionの併用は描画・状態変更前に拒否します。
- `last_say_box` stores the per-line preset; omission on the next say resets it to none. Old/invalid
  saved values restore without a frame. A saved main+position conflict ignores position.
- `last_say_box`へ行ごとの選択を保存。旧セーブ・不正値は枠なしで復元し、
  改変セーブでmainとpositionが競合した場合はpositionを無視します。
- Presets map to per-node `fc-say-box-fit` / `fc-say-box-main` classes through existing render
  commands. They are presentation presets, separate from future box identifiers. No render schema
  version change.

## Visual save/restore / 背景・立ち絵の保存復元

Hostはbg/mid/fgの現在のノード構成を`visualState`として保持する。保存するのは描画命令の履歴ではなく、
最新の画像・親子関係・順序・クラス・CSS変数からなる構成。overlayの本体・目・口、配置・倍率・反転、
blinkの有効状態、パーツ差し替え・退場・clearを反映する。ロードとRenderer再同期で親から子の順に再描画する。
瞬きの途中時刻は保存せず、復元時にCSSアニメーションを再開する。音声の再生位置や効果の途中状態は対象外。

`visualState`がない旧セーブは従来のレイヤー画像変数から復元するが、記録されていない立ち絵は復元できない。
修正後のセーブを取り直す必要がある。新形式の空の構成は正式な空として扱い、古い画像変数から復活させない。
読み込み時は既存の描画命令検証に加え、3つの描画レイヤー内の親子関係、ID重複、保護されたルートIDを検証する。
保存・読み込みは従来の64KiB制限、構成は128命令以内。上限超過時は読み込めないセーブを書かずに保存を失敗させる。

## `say.boxBackground` / 背景画像

```json
{
  "text": "こんにちは。",
  "box": "main",
  "boxBackground": { "kind": "image", "src": "ui/message-frame-blue.png" }
}
```

`boxBackground`は`box=main|fit`と併用する任意属性です。`kind=image`ではキーは`kind`と`src`のみ。
`kind=nineSlice`の形式は後述します。
現在のkindはimageのみ。PNG/JPEG/WebPの安全な相対パスを許可します。
`last_say_box_background`に検証済みJSON文字列を保存し、次行省略時はnullへ戻します。
復元時の不正値や旧セーブはCSS枠へ戻し、box=noneとの競合では画像を無視します。
描画命令のAppendNode/UpsertNodeにも同じ任意属性を持たせ、Contextとセーブでは相対パスを検証します。
対象はmessage直下の本文付きspan/pで、fitまたはmainの固定クラスを持つノードに限定します。
Hostは描画命令のコピーだけをblob URLへ解決し、Rendererは解決済みURLを検証します。
この追加では描画命令種別やバージョン値を変更しません。署名された公式sayと各境界を同時に更新します。

## sayの9スライス背景

`boxBackground`に以下の判別unionを追加します。`image`の既存形式は維持します。

```json
{
  "text": "東京都品川区へ。",
  "box": "main",
  "boxBackground": {
    "kind": "nineSlice",
    "src": "ui/message-frame-nine.png",
    "slice": { "top": 180, "right": 100, "bottom": 180, "left": 470 },
    "scale": 0.5
  }
}
```

`slice`・`scale`は省略可能。省略時は九等分・倍率1です。
`slice`は四方向全て必須、各1〜4095の整数。`scale`は有限数0.5〜4です。
未知キー・null・配列を拒否。`box=main/fit`のみ許可し、素材形式・相対パス・寸法制限はimageと共通です。
九等分の画像は各辺が3の倍数、手動分割は左右/上下の和が画像寸法未満である必要があります。
画像条件の不整合や欠損ではCSS枠へ戻し、本文表示を続けます。

四隅と枠の厚みは共通倍率、中央は伸縮。実際の表示領域に応じ希望倍率から0.5まで縮め、
収まらなければCSS枠、広がれば画像枠に戻ります。文字余白は作者CSSで別途調整します。
保存には元descriptorのみを保持し、blob URLや実効倍率は保存しません。
詳細な簡略タグは[SCENARIO_TAGS](./SCENARIO_TAGS.md)、描画仕様は[CSSアーキテクチャ](./CSS_ARCHITECTURE.md)を参照。

## sayの文字出現演出

say引数に任意の`effect: "none" | "fade"`と`effectDurationMs`を追加します。
fadeには正の`intervalMs`が必要。effectDurationMsはfade専用の1〜2000整数ms（既定200）。
省略/noneは従来の表示です。段階表示の出現間隔とフェード時間は別々に指定します。

```json
{ "text": "東京都品川区へ。", "intervalMs": 40, "effect": "fade", "effectDurationMs": 200 }
```

描画命令のtextRevealは`{ "intervalMs":40, "effect":{ "kind":"fade", "durationMs":200 } }`。
effect省略の旧形式は維持。未知キー・null・配列・非整数・範囲外の値を拒否します。
演出中の進行操作は全文完成に使用し、自然完了後または次の操作で進みます。
保存した中断命令も復元時にはtextReveal全体を外し、完成した本文を表示します。
