# Scenario Tag Reference (EN/JA)

This document is the canonical reference for scenario-writing tags in the current parser
(`src/parser.ts`).\
このドキュメントは、現行パーサー（`src/parser.ts`）におけるシナリオ記法タグの正規リファレンスです。

Phase 3 authoring syntax is parsed into an intermediate representation in `src/parser/authoring.ts`.
`src/parser.ts` lowers `@char`, `@blink`, `@hide`, `@clear`, and styled `@say[...]` inside labels
into runtime commands, used by the official host and demo server.\
Phase 3の執筆用構文は`src/parser/authoring.ts`で中間表現へ変換します。
`src/parser.ts`がラベル内の`@char`・`@blink`・`@hide`・`@clear`・装飾付き`@say[...]`を実行命令へ変換し、公式ホストとdemo
serverで再生します。

## Overview / 概要

- EN: Scenario is parsed line-by-line.
- JA: シナリオは行単位でパースされます。

- EN: Text outside label blocks is ignored.
- JA: ラベルブロック外のテキストは無視されます。

- EN: Empty lines inside labels are ignored.
- JA: ラベル内の空行は無視されます。

## Supported Tags / 対応タグ

| Tag / Form                         | EN                                               | JA                                               |
| ---------------------------------- | ------------------------------------------------ | ------------------------------------------------ |
| `{{# label: name }}`               | Open label block                                 | ラベルブロック開始                               |
| `{{ end }}`                        | Close current block (`label` or `choice`)        | 現在ブロック終了（`label` / `choice`）           |
| `{{# choice}}` + `- text -> label` | Choice/menu block                                | 選択肢ブロック                                   |
| `{{ @opName key="value" ... }}`    | Generic inline command                           | 汎用インラインコマンド                           |
| fenced `fcore:opName` block        | JSON command block                               | JSONコマンドブロック                             |
| `@release ...`                     | Asset release directive (parser/session handled) | アセット解放ディレクティブ（parser/session処理） |

## Phase 3 Authoring Syntax / Phase 3 執筆用構文

### Styled Say / 装飾付き台詞

```text
@say[whisper] そっと|東京都《とうきょうと》へ向かう。
@say[shout] みんな、集合！
@say[normal,x=65,y=20] この台詞を画面の右寄り・上寄りに置く。
通常の台詞に戻りました。
```

- EN: Use `@say[normal]`, `@say[whisper]`, or `@say[shout]` at column zero, followed by one space
  and a nonempty line. The choice applies only to that line. Ruby syntax works inside it. Unknown
  names and missing text are parse errors; indented text remains literal dialogue.
- JA: 行頭で`@say[normal]`・`@say[whisper]`・`@say[shout]`のいずれかを書き、半角スペースと
  空でない本文を続けます。指定はその一行だけに適用され、ルビも併用できます。
  未知の名前や本文なしは解析エラーです。字下げした行は文字どおりの台詞です。

- EN: Optional `,x=<percent>,y=<percent>` places the center of this line in the message layer. Both
  coordinates are required. Each accepts 0–100 with up to two decimal places. They are relative to
  the current game view, so they adapt to its size. Only numbers cross the runtime boundary;
  arbitrary CSS text is not accepted. The next plain line returns to normal flow.
- JA: 任意の`,x=<百分率>,y=<百分率>`で台詞の中心位置をメッセージ層に配置します。両方を
  指定し、0〜100の数値（小数2桁まで）を使います。現在のゲームビューを基準にするので、画面サイズに
  追従します。任意のCSS文字列は受け付けません。次の通常の台詞は元の配置に戻ります。

```text
@say[normal,interval=30] 一文字ずつ表示する台詞。
@say[whisper,y=75,interval=40,x=50] |東京都《とうきょうと》へ。
@say[normal,interval=0] 全文をすぐ表示する。
```

- EN: `interval` is an integer 0–1000 milliseconds per grapheme. Omitted or zero means immediate
  display. The style name stays first; `x`, `y`, and `interval` may follow in any order. Duplicate
  and unknown attributes, decimal intervals, exponents, and CSS expressions are errors. Ruby base
  and reading appear together after the base grapheme count times the interval.
- JA: `interval`は一文字（書記素）あたり0〜1000msの整数です。省略・0は即時表示です。
  スタイル名を先頭に置き、`x`・`y`・`interval`は順不同で指定できます。重複・未知属性・小数の速度・
  指数表記・CSS式はエラーです。ルビは親文字数ぶん待ってから本文と読みをまとめて出します。

- EN: In the official Host, the first advance operation while revealing completes the text only; the
  next advances the scenario. Natural completion does not advance. Loading restores complete text.
  Reduced motion, unavailable grapheme segmentation, over 2048 visual units, and the legacy demo
  inspector use immediate display. Existing ruby/text size limits still apply.
- JA: 公式Hostでは表示中の一回目の進行操作は全文表示だけを行い、次の操作でシナリオを進めます。
  自然完了では進みません。読込後は全文表示します。動きの軽減設定・書記素分割機能なし・2048単位超過・
  旧demo inspectorでは即時表示します。既存のルビ・本文サイズ制限も維持します。

CSS hooks and last-line restoration:
[CSS contract](./CSS_ARCHITECTURE.md#text-and-ruby--本文とルビ),
[say arguments](./COMMANDS.md#say-structured-text--sayの構造化本文).

### Block Commands / ブロックコマンド

```text
{{# label: start }}
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png
@blink kuu eye^=true
こんにちは。
{{ end }}
```

- EN: In `parseScenario`, only unindented `@char`, `@blink`, `@hide`, `@clear`, and `@say[...]`
  lines inside labels are authoring commands. Malformed recognized commands are errors; indented
  lines and other `@...` text remain ordinary dialogue. The existing `@release` directive retains
  its behavior.
- JA:
  `parseScenario`では、ラベル内の行頭の`@char`・`@blink`・`@hide`・`@clear`・`@say[...]`を執筆用コマンドとして解釈します。
  これらの書式不正はエラーです。字下げした行や他の`@...`は通常の台詞として扱い、
  既存の`@release`ディレクティブの動作は維持します。

- EN: The standalone `parseAuthoringLine` / `parseAuthoringScenario` APIs parse authoring IR only
  and reject unknown commands at column zero; they do not parse label or choice blocks.
- JA: 単独の`parseAuthoringLine`・`parseAuthoringScenario` APIは執筆用の中間表現だけを解析し、
  行頭の未知のコマンドを拒否します。ラベルや選択肢のブロックは解析しません。

- EN: Format is `@<command> <target> [key^=value ...]`.
- JA: フォーマットは `@<command> <target> [key^=value ...]` です。

- EN: Assignment must use `^=`. Any attribute token without `^=`, such as `base=smile` or
  `base:smile`, is a parse error.
- JA: 代入には必ず `^=` を使います。`base=smile` や `base:smile` のように `^=`
  を含まない属性トークンは parse error になります。

- EN: Character IDs and attribute keys must match `^[A-Za-z0-9_-]{1,64}$`. For `@char`, `layer`
  accepts `bg`, `mid`, or `fg` (default: `mid`); other keys name image parts, with 1–32 parts per
  command. For `@blink`, specify exactly one part with `true` or `false`.
- JA: キャラクターIDと属性キーは`^[A-Za-z0-9_-]{1,64}$`に一致する必要があります。
  `@char`の`layer`は`bg`・`mid`・`fg`（既定値`mid`）、その他のキーは画像パーツ名です。
  1命令につき1〜32パーツを指定できます。`@blink`では一つのパーツに`true`か`false`を指定します。

- EN: Image values are unquoted asset paths relative to the asset root (`public/assets/` in the
  development host), up to 256 ASCII characters. Segments start with a letter, digit, `_`, or `-`;
  remaining characters may also include `.`. Separate segments with `/`. URLs, absolute paths, `..`,
  backslashes, empty segments, whitespace, query strings, and fragments are rejected.
- JA:
  画像の値は素材ルート（開発ホストでは`public/assets/`）からの相対パスを、引用符なしで指定します。
  最大256文字のASCII文字列で、各区切りは英数字・`_`・`-`で始まり、以降は`.`も使用できます。
  ディレクトリは`/`で区切ります。URL・絶対パス・`..`・バックスラッシュ・空の区切り・空白・
  クエリー・フラグメントは拒否します。

- EN: Paths are literal: `smile` refers to an asset named `smile`; no alias lookup or `.png`
  extension is added. Place the referenced image files under the asset root. Missing files fail
  through the existing asset-loading path.
- JA: `smile`はそのまま`smile`という素材を指し、別名解決や`.png`の自動補完は行いません。
  指定した画像ファイルを素材ルート以下に配置してください。存在しない素材は既存の読み込み処理でエラーになります。

- EN: `@char` reuses `overlay` defaults for position, scale, and flip. Repeating a character/part ID
  updates that part; omitted parts remain. Use the existing JSON `overlay` syntax for placement
  options or part removal; these are not additional shorthand attributes.
- JA: `@char`の位置・拡大率・反転は`overlay`の既定値を使用します。
  同じキャラクターID・パーツ名を指定するとそのパーツを更新し、省略したパーツは残します。
  配置指定やパーツ削除には既存のJSON形式の`overlay`を使います。これらは簡略タグの追加属性ではありません。

- EN: `@char kuu base^=smile eye^=open` becomes:
- JA: `@char kuu base^=smile eye^=open` は次の形へ変換されます:

```json
{
  "type": "overlay",
  "characterId": "kuu",
  "layer": "mid",
  "parts": [
    { "part": "base", "src": "smile" },
    { "part": "eye", "src": "open" }
  ]
}
```

- EN: `@blink kuu eye^=true` becomes:
- JA: `@blink kuu eye^=true` は次の形へ変換されます:

```json
{
  "type": "blink",
  "characterId": "kuu",
  "part": "eye",
  "enabled": true
}
```

### Character Exit / キャラクター退場

```text
@hide kuu
```

- EN: Takes exactly one character ID, with the same safe-token rules as `@char`, and no attributes.
  Lowers to `{ op: "hide", args: { characterId: "kuu" } }`.
- JA: `@char`と同じ安全トークン規則のキャラクターIDを一つ指定します。追加属性は受け付けません。
  `{ op: "hide", args: { characterId: "kuu" } }`へ変換します。

- EN: Removes the character box and all its descendants, including base, blinking eyes, lip images,
  and accessory parts. Backgrounds, dialogue, and other characters remain. A missing character is a
  no-op; a later `@char` creates a fresh box with only the newly specified parts.
- JA: キャラクターの箱と、その中の立ち絵・瞬きの目・口画像・装飾など全パーツを削除します。
  背景・台詞・他のキャラクターは残します。対象が存在しなくても進行し、後続の`@char`では
  新しく指定したパーツだけで再登場します。

- EN: To resume blinking after exit, specify the eye asset again and enable blinking after `@char`.
  A base-only re-entry does not restore the previous eye part or animation.
- JA: 退場後も瞬きさせる場合は、目画像を指定し直し、`@char`の後に瞬きを有効化します。
  立ち絵だけの再登場では、以前の目パーツやアニメーションは復元しません。

```text
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png
@blink kuu eye^=true
```

- EN: This is an immediate visual exit, not an audio-stop command. It uses the existing Host subtree
  asset-ownership cleanup; assets still used elsewhere remain protected. Legacy ungrouped blink
  images without a character ID are not targeted. Lip images are supported parts; automatic lip-sync
  remains a separate roadmap item.
- JA: 即時の画面上の退場であり、音声停止命令ではありません。既存のHostの子孫ノードを含む
  素材使用管理の解除を利用し、他で使っている素材は保護を維持します。
  キャラクターIDのない旧式の独立した瞬き画像は対象になりません。
  口画像も削除対象ですが、自動口パク機能はロードマップ上の別項目です。

### Layer Clear / レイヤー一括消去

```text
@clear mid
```

- EN: Specify exactly one of `bg`, `mid`, or `fg`, with no attributes. Lowers to
  `{ op: "clear", args: { layer: "mid" } }`. The JSON command `fcore:clear` accepts only `layer`.
- JA: `bg`・`mid`・`fg`のいずれか一つを指定し、追加属性は受け付けません。
  `{ op: "clear", args: { layer: "mid" } }`へ変換します。JSON命令`fcore:clear`の引数も`layer`だけです。

- EN: Removes every descendant of the selected layer, including all characters, blinking eyes, lip
  images, and decorations. Keeps the layer container, other layers, dialogue, and audio. An empty
  layer is a no-op. This clears the layer's contents, not just its characters.
- JA: 指定レイヤー内の全キャラクター・瞬きの目・口画像・装飾をまとめて削除します。
  レイヤーの箱自体と、他のレイヤー・台詞・音声は残します。空のレイヤーでも進行します。
  キャラクターだけでなく、対象レイヤーの中身全てを消す命令です。

- EN: Uses existing `ClearSubtree` rendering and Host asset-ownership cleanup. Assets used by other
  nodes stay protected. Re-entry requires specifying the desired parts and enabling blink again, as
  with `@hide`. Layer CSS settings and scenario variables are not reset.
- JA: 既存の`ClearSubtree`とHostの素材使用管理の解除を利用し、他のノードで使用中の素材は保護します。
  再登場では`@hide`と同様にパーツを指定し、瞬きを有効化し直します。
  レイヤーのCSS設定やシナリオ変数はリセットしません。

- EN: `message`, `system`, `all`, arbitrary node IDs, selectors, and extra arguments are rejected.
- JA: `message`・`system`・`all`・任意のノードIDやセレクター・追加引数は拒否します。

### Ruby Text / ルビ

```text
|東京都《とうきょうと》|品川区《しながわく》
```

- EN: Ruby syntax follows the Narou-compatible `|base《ruby》` form.
- JA: ルビ構文は小説家になろう互換の `|文字《ルビ》` 形式です。

- EN: Ruby text is parsed into text segments such as `{ text, ruby? }`.
- JA: ルビ付きテキストは `{ text, ruby? }` のセグメント列へ変換されます。

- EN: Ordinary dialogue lines inside labels pass through the canonical ruby parser into
  `say { text, segments }`. `text` contains the base text without ruby markers; `segments` preserves
  readings. Renderer creates native `ruby` / `rt` elements with literal text nodes, never HTML
  parsing.
- JA: ラベル内の通常の台詞行を既存のルビパーサーで解析し、`say { text, segments }`へ渡します。
  `text`はルビ記号を除いた本文、`segments`は読みを含む構造です。Rendererが`ruby`・`rt`要素を作り、
  本文・読みは文字として設定します。HTMLとして解釈しません。

- EN: Multiple ruby groups may appear alongside ordinary text. Incomplete delimiters or empty base
  text/readings remain literal. The supported delimiter is ASCII `|`; implicit kanji ruby and
  full-width `｜` are not supported. Choice labels and explicit inline/JSON `say.text` remain
  literal; JSON authors can supply validated `segments` explicitly.
- JA:
  一つの行で複数のルビと普通の文章を混在できます。閉じ忘れや本文・読みが空の記法は文字のままです。
  区切りは半角`|`で、漢字への区切り省略指定や全角`｜`には未対応です。
  選択肢とインライン／JSONの`say.text`は文字のまま扱います。JSONでは検証対象の`segments`を明示できます。

- EN: Structured lines allow 1–256 nonempty segments, containing only `text` and optional nonempty
  `ruby`, with at most 8192 UTF-16 code units across base text and readings. Joined base text must
  match `say.text`. The runtime's existing 8 KiB serialized argument limit also applies.
- JA: 構造化した行は1〜256個の空でないセグメントで、項目は`text`と任意の空でない`ruby`だけです。
  本文と読みの合計は8192 UTF-16コード単位以内で、本文を連結した結果は`say.text`と一致させます。
  既存の実行時引数上限（シリアライズ後8 KiB）も適用されます。

- EN: Last-line save/restore preserves ruby. Old saves without annotations still display plain text;
  malformed or mismatched saved annotations fall back to the saved plain text. Subsequent plain
  dialogue clears previous ruby metadata. This does not implement typing or broader scene
  restoration.
- JA: 最後の台詞の保存・復元ではルビも維持します。ルビ情報のない旧セーブは本文を表示し、
  保存されたルビ情報が不正・本文と不一致なら本文だけへ戻します。次の普通の台詞では古いルビ情報を解除します。
  一文字ずつの表示や、場面全体の復元は別の作業です。

## Block Syntax / ブロック構文

### Label Block / ラベルブロック

```text
{{# label: start }}
Hello
{{ end }}
```

- EN: Label name regex is `[A-Za-z0-9_]+`.
- JA: ラベル名は `[A-Za-z0-9_]+` に一致する必要があります。

- EN: Duplicate label names are parse errors.
- JA: ラベル名の重複はパースエラーです。

### Choice Block / 選択肢ブロック

```text
{{# choice}}
- Go -> end_label
- Stay -> start
{{ end }}
```

- EN: Choice item format is `- <text> -> <label>`.
- JA: 選択肢1行の形式は `- <text> -> <label>` です。

- EN: Parsed as `op: "menu", args: { choices: [...] }`.
- JA: `op: "menu", args: { choices: [...] }` に変換されます。

## Generic Inline Command / 汎用インラインコマンド

```text
{{ @asset type="bg" src="sample.jpg" }}
```

- EN: `opName` regex is `[A-Za-z0-9_]+`.
- JA: `opName` は `[A-Za-z0-9_]+` です。

- EN: Args are parsed as string key/value pairs only.
- JA: 引数は文字列キー/値としてのみ解釈されます。

- EN: Value must use double quotes (`"`).
- JA: 値はダブルクォート（`"`）必須です。

- EN: Supported escapes in quoted values are `\"` and `\\`.
- JA: クォート値内で使えるエスケープは `\"` と `\\` です。

## JSON Command Block / JSONコマンドブロック

````text
```fcore:setup_game
{"key1":"value1","key2":123,"key3":[1,2,3]}
```
````

- EN: Block body is parsed with `JSON.parse`.
- JA: ブロック本体は `JSON.parse` でパースされます。

- EN: Top-level JSON value must be an object.
- JA: JSON のトップレベルはオブジェクト必須です。

- EN: Unterminated block or malformed JSON is a parse error.
- JA: ブロック未終端やJSON不正はパースエラーです。

### Wait Command / 待機コマンド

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

- EN: Suspends scenario progression until the target condition completes or `timeout` elapses.
- JA: 指定した条件が満たされるか `timeout` に到達するまで、シナリオ進行を一時停止します。
- EN: Full parameter notes are in [Available Commands](./COMMANDS.md#fcorewait--待機コマンド).
- JA: 詳細なパラメータ説明は [Available Commands](./COMMANDS.md#fcorewait--待機コマンド)
  を参照してください。

## `@release` Directive / `@release` ディレクティブ

```text
@release bg/intro.jpg [fg/hero.png],(se/click.ogg)
```

- EN: Parsed as `op: "release_assets", args: { ids: [...] }`.
- JA: `op: "release_assets", args: { ids: [...] }` に変換されます。

- EN: Accepts whitespace/comma-separated IDs.
- JA: ID は空白区切り・カンマ区切りに対応します。

- EN: `[]`, `()`, `{}` wrappers around each token are stripped.
- JA: 各トークンの `[]` / `()` / `{}` ラッパーは除去されます。

- EN: Limits: max 32 IDs, max 4096 bytes (serialized args).
- JA: 制限: 最大32件、引数シリアライズ後4096バイトまで。

- EN: Rejects dangerous IDs (`..`, `\`, scheme like `http:`, `//`, invalid chars).
- JA: 危険なID（`..`、`\`、`http:` などのスキーム、`//`、不正文字）を拒否します。

## Plain Text / プレーンテキスト

- EN: Non-tag lines inside a label are converted to:
  - `{ op: "say", args: { text: "<original line>" } }`
- JA: ラベル内の非タグ行は次に変換されます:
  - `{ op: "say", args: { text: "<元の行文字列>" } }`

## Parse Error Behavior / パースエラー時の挙動

- EN: Parser currently throws a generic `Error("parse error")`.
- JA: 現在のパーサーは汎用 `Error("parse error")` を投げます。

- EN: Invalid tag structure should be fixed in scenario text, not at runtime.
- JA: 不正タグ構造はランタイムではなくシナリオテキスト側で修正してください。

## Full Example / 全体例

````text
{{# label: start }}
Welcome.

{{ @asset type="bg" src="sample.jpg" }}

```fcore:set
{"target":"hp","expression":"10 ^- 1"}
```

{{# choice}}
- Continue -> next
- Quit -> end
{{ end }}
{{ end }}

{{# label: next }}
@release bg/old_scene.jpg
Next scene.
{{ end }}
````

## テキストボックス / Say boxes

```text
@say[normal,box=main,interval=30] |東京都《とうきょうと》へ。
@say[whisper,box=fit,x=50,y=40] 小さな枠の台詞。
@say[normal,box=none] 枠なし。
```

- EN: Optional `box` selects `none` (default), `fit` (full-text-sized CSS frame), or `main`
  (bottom-center standard frame). Style stays first; box/x/y/interval attributes are
  order-independent. Selection is per line, not persistent. Main forbids x/y; fit and none retain
  existing placement.
- JA: `box`は`none`（省略時・枠なし）・`fit`（全文サイズに合うCSS枠）・`main`（下部中央の標準枠）。
  スタイル名は先頭、以降の属性は順不同。行ごとの指定で、次の台詞へ引き継ぎません。
  `main`とx/yの併用はエラー。`fit`・`none`は既存の座標指定が可能です。
- EN: Reveal reserves full-text layout; ruby, styles and complete-text restoration are supported.
  Main grows up to 90% of the view height, then scrolls. Scroll gestures and clicks within 350ms
  after scrolling do not advance; a later ordinary click uses the normal reveal/advance behavior.
- JA: 文字送り中も全文の領域を確保し、ルビ・文字装飾・全文復元に対応します。
  mainは画面高の90%まで伸び、超過分はスクロール。スクロール操作と直後350msのクリックは進行を抑制します。
- JA: 枠の寸法や色は信頼済みRenderer CSSで調整します。[CSS契約](./CSS_ARCHITECTURE.md)を参照。
  画像・9スライス背景は以下を参照。複数同時表示は後続です。

## 一枚絵のテキストボックス背景 / Image box background

```text
@say[normal,box=main,boxImage=ui/message-frame-blue.png,interval=30] |東京都《とうきょうと》へ。
@say[whisper,boxImage=ui/message-frame-blue.png,box=fit,x=50,y=40] 小さな台詞。
```

`boxImage`は安全な素材相対パス（最大256文字、PNG/JPEG/WebP）。`box=main`または`box=fit`を明示します。
属性は順不同。重複、未知形式、外部URL、絶対パス、..、バックスラッシュを拒否します。
画像はボックス全体へ伸縮します。九分割ではないため、縦横比を変えると装飾も変形します。
PNGの透過部分を活かし、画像表示中はCSS枠の色と線を隠します。
失敗・欠損・デコード後の幅／高さが4096px超の場合はCSS枠で本文を表示します。
行ごとの指定で、通常のCSS枠・枠なしへ切り替えると解除します。
保存には画像の相対パスが入り、ロード時に再取得します。失敗時も有効な指定は保存され、後のロードで再試行できます。
`src/renderer/game.css`の公式デモ設定は3:1のメイン枠です。作者は画像に合わせて比率・余白を変更できます。
9スライスは別属性で指定します。名前欄への文字表示・複数同時表示は含みません。

## 9スライスのテキストボックス背景 / Nine-slice box background

```text
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png] 九等分の枠。
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=0.5] 手動分割。
```

`boxNineSlice`は一枚絵と同じ安全な相対素材パスを使い、`boxImage`と排他です。
`box=main/fit`の明示が必要。属性順は自由、重複や未知属性は拒否します。
`boxSlice`は上:右:下:左の原画像端からのpx距離で、各1〜4095の整数。
省略時は九等分とし、元画像の幅・高さがそれぞれ3の倍数である必要があります。
手動指定では左右・上下の和が元画像寸法未満で、中央領域が残る必要があります。
`boxScale`は原画像1pxあたりのCSS px倍率（0.5〜4、省略時1）。
`boxSlice`と`boxScale`は`boxNineSlice`指定時のみ使えます。

四隅と四辺の厚みは同じ実効倍率。枠が重なる場合は共通倍率を0.5まで縮小し、
それでも収まらなければ通常CSS枠で本文を表示します。広がれば画像枠へ復帰します。
中央と辺の長さは伸縮し、模様の歪みは素材・寸法を作者が調整します。
本文余白は`--fc-say-box-padding`で独立して設定し、分割幅から自動算出しません。
画像枠は本文スクロール中も表示領域に留まります。
保存は元の素材ID・分割・希望倍率を保持し、復元時に画面から実効倍率を再計算します。
画像欠損や分割値と画像寸法の不整合では背景のみCSS枠へ戻します。
名前欄への文字表示と複数ボックスの同時表示は含みません。

## 文字出現フェード / Text appearance fade

```text
@say[normal,box=main,interval=40,effect=fade] |東京都《とうきょうと》へ。
@say[normal,interval=40,effect=fade,effectDuration=500] ゆっくりフェード。
```

`effect`は`none|fade`（省略時none）。fadeには正の`interval`を明示します。
`effectDuration`はfade専用で1〜2000整数ms、省略時200ms。出現間隔intervalとは独立です。
属性順は自由、重複・未知値・interval省略/0との併用は拒否します。
ルビは親文字と読みを一つにまとめてフェード。最後の文字も演出が終わるまで保持します。
演出中のクリックは全文を即時完成し、その次のクリックで進行します。
ロード後・動きを減らす設定・段階表示不可の場合は演出なしの全文表示です。
演出は行ごとの指定。省略した次の行へ引き継ぎません。
作者はgame.cssで見た目を調整できますが、時間はRendererの共通変数を使用します。
