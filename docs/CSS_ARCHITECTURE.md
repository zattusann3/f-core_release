# Renderer CSS Architecture (EN/JA)

This document defines the Renderer CSS contract for f-core. このドキュメントは、f-core の Renderer
CSS 契約を定義します。

## Scope / 対象範囲

- EN: This contract applies to the iframe Renderer document (`renderer.html` and
  `public/renderer.html`) and styles loaded through `src/renderer.css`.
- JA: この契約は iframe Renderer 文書（`renderer.html` および `public/renderer.html`）と、
  `src/renderer.css` から読み込まれるスタイルに適用します。

- EN: Plugins may emit DOM nodes and CSS variables through RenderCommands, but must not assume
  undocumented layer IDs, class names, or stacking behavior.
- JA: プラグインは RenderCommand を通じて DOM ノードや CSS 変数を発行できますが、未文書化の
  レイヤーID、クラス名、重なり順に依存してはいけません。

## Five Renderer Layers / 5層レイヤー構造

Renderer DOM must keep these five direct stage layers: Renderer DOM は、`#fc-stage`
直下に以下の5層を維持します。

| Layer ID            | z-index | Role (EN)                                                 | 役割 (JA)                            |
| ------------------- | ------: | --------------------------------------------------------- | ------------------------------------ |
| `#fc-layer-bg`      |     `0` | Background images and background motion.                  | 背景画像と背景演出。                 |
| `#fc-layer-mid`     |    `10` | Characters and middle-ground objects.                     | 立ち絵・中景オブジェクト。           |
| `#fc-layer-fg`      |    `20` | Foreground effects such as rain, snow, overlays.          | 雨・雪・画面前景などの前景演出。     |
| `#fc-layer-message` |    `30` | Message text, choices, and user-facing scenario controls. | メッセージ、選択肢、シナリオ進行UI。 |
| `#fc-layer-system`  |    `40` | Future system UI above scenario UI.                       | 将来のシステムUI。                   |

Layer order is an absolute Renderer contract. レイヤー順は Renderer 契約上の絶対ルールです。

- EN: Do not reorder these IDs or reuse their z-index values for another root layer.
- JA: これらのIDの順序を入れ替えたり、別のルートレイヤーへ同じ z-index
  を割り当てたりしてはいけません。

- EN: New root layers require an explicit architecture decision, because they change the rendering
  contract seen by plugins and scenarios.
- JA:
  新しいルートレイヤーの追加は、プラグインとシナリオから見える描画契約を変えるため、明示的な設計判断が必要です。

## Character Container Contract / キャラクターコンテナ契約

Characters use a box-and-parts structure. キャラクターは「箱」と「パーツ」の構造で扱います。

```html
<div id="fc-char-kuu" class="fc-character-box">
  <img class="fc-character-part fc-part-base" />
  <img class="fc-character-part fc-part-eye" />
  <img class="fc-character-part fc-part-lip" />
</div>
```

### Character Box / キャラクターの箱

- EN: `.fc-character-box` is the character-level container.
- JA: `.fc-character-box` はキャラクター単位のコンテナです。

- EN: Its DOM ID must be `fc-char-{id}`.
- JA: DOM ID は `fc-char-{id}` 形式にします。

- EN: `{id}` must be a safe token made from ASCII letters, numbers, `_`, or `-`.
- JA: `{id}` は ASCII 英数字、`_`、`-` のみで構成される安全なトークンにします。

- EN: The box owns character-level placement, grouping, and bulk removal.
- JA: 箱はキャラクター単位の配置、グルーピング、一括削除を担います。

- EN: Intermediate character containers must not clip their children; use `overflow: visible`.
- JA: 中間のキャラクターコンテナは子要素をクリップしてはいけません。`overflow: visible` を使います。

### Character Parts / キャラクターパーツ

- EN: Character parts are the visual children inside `.fc-character-box`.
- JA: キャラクターパーツは `.fc-character-box` 内の見た目の子要素です。

- EN: Part nodes should use `.fc-character-part` for the shared part contract.
- JA: パーツノードは共通契約として `.fc-character-part` を使うべきです。

- EN: Absolutely positioned parts do not give the character box an intrinsic width. Each part
  centers its own image width on the shared bottom anchor with `translateX(-50%)`; translating the
  box alone cannot center these images. Base and blink images should use matching canvas dimensions
  and alignment so their features remain registered.
- JA: 絶対配置のパーツはキャラクターの箱に画像幅を与えません。各パーツ自身に
  `translateX(-50%)`を適用し、共通の下端基準点に画像の中央を揃えます。
  箱だけを移動しても画像は中央揃えになりません。ベース画像と瞬き画像はキャンバスの大きさと
  絵の位置を揃え、重ねたときに顔などの位置が一致するようにします。

- EN: Each part must also expose `.fc-part-{part}`.
- JA: 各パーツは `.fc-part-{part}` も公開します。

- EN: `{part}` must be a safe token made from ASCII letters, numbers, `_`, or `-`.
- JA: `{part}` は ASCII 英数字、`_`、`-` のみで構成される安全なトークンにします。

- EN: Wait targets and future animation systems resolve structured scenario input such as
  `characterId: "kuu", part: "eye"` to the safe selector `#fc-char-kuu .fc-part-eye`.
- JA: Wait 対象や将来のアニメーション機構は、`characterId: "kuu", part: "eye"` のような構造化された
  シナリオ入力を、安全なセレクタ `#fc-char-kuu .fc-part-eye` に変換します。

## Text and Ruby / 本文とルビ

- EN: A styled say span has `.fc-say` and exactly one of `.fc-say-style-normal`,
  `.fc-say-style-whisper`, or `.fc-say-style-shout`. Scenario authors select the name through
  `@say[style] text` or `say.style`; the Renderer stylesheet owns the actual presentation. Game
  stylesheets may override these class hooks. Unstyled say keeps its existing span without them.
- JA: 装飾付きsayのspanは`.fc-say`と`.fc-say-style-normal`・`.fc-say-style-whisper`・
  `.fc-say-style-shout`のいずれか一つを持ちます。シナリオでは`@say[style] 本文`または`say.style`
  で名前を選び、見た目はRendererのCSSが担当します。ゲーム側CSSでこれらを上書きできます。
  指定のないsayは従来のspanのままです。

- EN: Positioned say adds `.fc-say-positioned` plus `--fc-say-x` and `--fc-say-y` percent values on
  the same span. Its center is placed relative to `#fc-layer-message`; Renderer CSS provides
  absolute positioning, centering transform, and a responsive maximum width. The plugin accepts only
  bounded numeric `position` coordinates and converts them to percent values. Styling and position
  are per line, so the next unstyled say has no placement class or variables.
- JA: 配置付きsayは同じspanに`.fc-say-positioned`と百分率の`--fc-say-x`・`--fc-say-y`を付けます。
  `#fc-layer-message`を基準に中心を置き、絶対配置・中央アンカー・可変幅の上限はRendererのCSSが
  担当します。プラグインは範囲内の数値座標だけを受け付けて百分率へ変換します。装飾と配置は一行限りで、
  次の通常のsayには配置クラスも変数も付きません。

- EN: `AppendNode` / `UpsertNode` with `span` or `p` may carry validated
  `textSegments: { text, ruby? }[]` alongside matching plain `text`. Renderer owns the internal
  text/ruby nodes. No arbitrary HTML, attributes, selectors, or extra tags are accepted through
  segments; the generic safe-tag list is unchanged.
- JA: `span`・`p`の`AppendNode`／`UpsertNode`は、本文`text`と一致する検証済みの
  `textSegments: { text, ruby? }[]`を持てます。内部の本文・ルビ要素はRendererが作成します。
  セグメントから任意のHTML・属性・セレクター・タグを渡すことはできず、汎用の許可タグ一覧も維持します。

- EN: `.fc-rich-text` marks structured text containers, `.fc-ruby` marks each native `ruby`, and
  `.fc-ruby-reading` marks its `rt`. Ruby sits above its base at half the inherited font size.
  Container line height and top padding reserve room for readings. These styles live in `text.css`.
- JA: 構造化本文の箱は`.fc-rich-text`、`ruby`は`.fc-ruby`、`rt`は`.fc-ruby-reading`です。
  読みは本文の上に継承フォントサイズの半分で表示します。箱の行高と上余白で読みの場所を確保します。
  これらのスタイルは`text.css`に置きます。

- EN: Updating text replaces all previous text/ruby children. An unstructured update removes
  `.fc-rich-text`. Say still replaces the message layer's previous contents as one span; ruby nodes
  do not create additional progression steps. Custom text animation selection remains future work.
- JA:
  本文更新では古い本文・ルビの子要素を全て置き換えます。通常本文への更新では`.fc-rich-text`も外します。
  sayは従来どおり一つのspanとしてメッセージ層の内容を置き換え、ルビによって進行クリック数は増えません。
  任意の文字アニメーション選択は今後の作業です。

### Sequential Reveal / 逐次表示

- EN: Message-layer `span`/`p` commands with plain `text` may carry `textReveal: { intervalMs }`.
  The interval is an integer 0–1000 and no extra reveal keys are accepted. Renderer keeps one
  presentation controller and one frame callback; it never updates scenario variables per character.
- JA: メッセージ層直下の本文付き`span`・`p`は`textReveal: { intervalMs }`を持てます。
  速度は0〜1000の整数で、余分な項目は拒否します。Rendererの一つのコントローラとフレーム処理で
  表示し、文字単位ではシナリオ変数を更新しません。

- EN: `.fc-text-unit` is an inline grapheme span or a whole native ruby. Pending units have
  `.fc-text-unit-pending` (`visibility: hidden`, preserving full layout); revealed units have
  `.fc-text-unit-visible`. The container has `.fc-text-revealing` while active and
  `.fc-text-complete` once complete. Completing also disables unit animations/transitions. Keep
  animation transforms on units so positioned-say centering remains intact.
- JA: `.fc-text-unit`は一書記素のinline spanまたはルビ全体のnative rubyです。
  未表示は`.fc-text-unit-pending`で領域を保ったまま隠し、表示時は`.fc-text-unit-visible`を付けます。
  表示中の箱は`.fc-text-revealing`、完了時は`.fc-text-complete`となり、単位のアニメーション・
  transitionも完了させます。位置合わせのtransformと干渉しないよう、効果は単位へ適用します。

- EN: Visual units are `aria-hidden`; a separate `.fc-text-accessible` span exposes the full literal
  text/ruby once to assistive technology, without per-character live announcements. Full display is
  used for reduced motion, missing `Intl.Segmenter`, zero interval, or >2048 units.
  Replacement/removal/ancestor clear and page teardown cancel pending callbacks.
- JA: 見た目の単位は`aria-hidden`とし、別の`.fc-text-accessible`で全文・ルビを支援技術へ一度だけ
  提供します。文字単位のlive通知は行いません。動きの軽減設定・`Intl.Segmenter`なし・速度0・
  2048単位超過は全文表示です。本文の置換・削除・祖先の消去・ページ破棄で予約処理を解除します。

- EN: Official Host render batches carry fresh `viewId`s. Screen clicks and the Host Next button use
  the same `advanceRequest`/`advanceResult` gate: reveal consumes one operation; the next may
  advance. IDs are checked against the current view and pending request, with a 2s failure timeout.
  Legacy render messages without view IDs display immediately. Restore strips reveal descriptors.
- JA: 公式Hostは描画バッチに新しい`viewId`を付け、画面クリックと「次へ」を同じ確認往復へ通します。
  全文表示だけで一操作を消費し、次の操作で進みます。現在の画面と要求のIDを照合し、2秒の失敗時は
  進行しません。IDなしの旧描画経路は即時表示し、復元では文字送り指定を除きます。

## File Split / ファイル分割と責務

`src/renderer.css` is the only Renderer CSS entrypoint loaded by HTML. `src/renderer.css` は HTML
から読み込まれる唯一の Renderer CSS エントリーポイントです。

```css
@import "./renderer/base.css";
@import "./renderer/layers.css";
@import "./renderer/character.css";
@import "./renderer/text.css";
@import "./renderer/effects.css";
@import "./renderer/plugins/blink.css";
```

| File                             | Responsibility (EN)                                                    | 責務 (JA)                                                               |
| -------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `src/renderer.css`               | Entrypoint only. Contains imports, not direct style rules.             | エントリーポイント専用。直接のスタイル定義を置かず、import のみを持つ。 |
| `src/renderer/base.css`          | Global base layout such as `body` and `#fc-stage`.                     | `body` と `#fc-stage` などの根本レイアウト。                            |
| `src/renderer/layers.css`        | Five layer structure, z-index contract, and generic layer image rules. | 5層構造、z-index 契約、レイヤー共通画像ルール。                         |
| `src/renderer/character.css`     | Character box and shared character-part foundation.                    | キャラクターの箱と共通パーツ基盤。                                      |
| `src/renderer/text.css`          | Structured text spacing and native ruby presentation.                  | 構造化本文の行間・余白とルビ表示。                                      |
| `src/renderer/effects.css`       | Generic effects such as shake and message-layer animation variables.   | shake などの汎用演出とメッセージレイヤーの演出変数。                    |
| `src/renderer/plugins/blink.css` | Styles owned by the official `blink` plugin.                           | 公式 `blink` プラグイン固有のスタイル。                                 |

This split keeps the Renderer contract readable and reduces accidental coupling between core layers,
character composition, generic effects, and plugin-specific styles.
この分割により、コアレイヤー、キャラクター合成、汎用演出、プラグイン固有スタイルの偶発的な結合を避けます。

## Anti-Patterns / アンチパターン

### Stage Clipping / ステージのクリッピング

- EN: `#fc-stage { overflow: hidden; }` is intentional and required.
- JA: `#fc-stage { overflow: hidden; }` は意図した仕様であり、必要です。

- EN: f-core is a visual novel runtime; content outside the game view should be clipped at the stage
  boundary.
- JA: f-core
  はノベルゲームランタイムであり、ゲーム画面外の内容はステージ境界で切り取られるべきです。

- EN: Do not remove stage clipping to work around character rotation or scaling issues.
- JA: キャラクターの回転・拡大の問題を回避するために、ステージのクリッピングを外してはいけません。

### Intermediate Clipping / 中間コンテナでのクリッピング

- EN: Do not put `overflow: hidden` on `#fc-layer-mid`, `.fc-character-box`, or other character
  grouping containers unless a specific architecture decision allows it.
- JA:
  明示的な設計判断がない限り、`#fc-layer-mid`、`.fc-character-box`、その他のキャラクター用中間コンテナに
  `overflow: hidden` を置いてはいけません。

- EN: Character rotation and scaling should be clipped only by `#fc-stage`, not by invisible
  intermediate boxes.
- JA: キャラクターの回転・拡大は `#fc-stage`
  でのみ切り取られるべきであり、不可視の中間箱で切り取ってはいけません。

### Transform Origin / 変形の基準点

- EN: Character boxes and standing-image parts should generally use
  `transform-origin: center bottom`.
- JA: キャラクターの箱や立ち絵パーツは、原則として `transform-origin: center bottom` を使います。

- EN: This makes scale and rotation feel anchored near the feet, which is usually correct for
  standing characters.
- JA: これにより、拡大縮小や回転が足元を基準に見え、立ち絵として自然になります。

- EN: Plugin-specific transforms may override this only when the plugin documents its own Renderer
  contract.
- JA: プラグイン固有の変形がこれを上書きする場合は、そのプラグイン自身の Renderer
  契約を文書化する必要があります。

## Naming Rules / 命名規則

- EN: Engine-owned public CSS classes and custom properties use the `fc-` or `--fc-` prefix.
- JA: エンジンが所有する公開 CSS クラスとカスタムプロパティは、`fc-` または `--fc-`
  プレフィックスを使います。

- EN: Plugin-specific CSS must not use generic names such as `.active`, `.layer`, or `.image`.
- JA: プラグイン固有 CSS は `.active`、`.layer`、`.image` のような汎用名を使ってはいけません。

- EN: Public CSS variables must be treated as Renderer API surface.
- JA: 公開 CSS 変数は Renderer API として扱います。

- EN: Renaming IDs, classes, CSS variables, or z-index values in this document is a breaking
  contract change.
- JA: このドキュメントに記載された ID、クラス、CSS 変数、z-index 値の変更は破壊的な契約変更です。

## Say box presets / 台詞の背景枠

CSS枠は既存say要素ごとの`.fc-say-box-fit`・`.fc-say-box-main`で描画する。
背景は要素自身のbackground/borderで本文の背後に描き、追加のレイヤー・クリック領域を作らない。
文字のstyleとは独立し、ルビ・文字送りの子要素を共有する。fitは全文サイズ、mainは下部中央。
枠のCSSはmessage層のIDや「唯一のボックス」という条件に依存せず、将来の複数ボックスでも再利用する。
現在のシナリオ進行・文字送り・保存は単一台詞であり、同時表示機能が実装済みという意味ではない。

| CSS変数                    | 初期値                             | 用途                        |
| -------------------------- | ---------------------------------- | --------------------------- |
| `--fc-say-box-bg`          | `rgb(12 16 28 / 88%)`              | 背景                        |
| `--fc-say-box-color`       | 文字styleの色、未指定は白          | 本文色                      |
| `--fc-say-box-border`      | `1px solid rgb(255 255 255 / 65%)` | 境界線                      |
| `--fc-say-box-padding`     | `1em`                              | 内余白                      |
| `--fc-say-main-width`      | `92%`                              | メイン枠の幅                |
| `--fc-say-main-max-width`  | `60rem`                            | 最大幅                      |
| `--fc-say-main-min-height` | `7em`                              | 最小高さ（画面高90%が上限） |
| `--fc-say-main-bottom`     | `4%`                               | 下端の余白                  |

作者は`src/renderer/text.css`の末尾に作品の設定を記述し、ホストをビルドする。
これは信頼済みのビルド入力であり、シナリオから任意CSSを読み込む機構ではない。
要素単位の指定または共有の既定値として調整できる。

```css
.fc-say-box-main {
  --fc-say-main-width: 88%;
  --fc-say-main-min-height: 9em;
  --fc-say-box-padding: 1.2em;
}
@media (max-width: 480px) {
  .fc-say-box-main {
    --fc-say-main-width: 96%;
    --fc-say-main-bottom: 2%;
  }
}
```

mainは最大高90%を超える長文を縦スクロールで表示する。ページ分割・自動スクロールは行わない。
Rendererはスクロール・ドラッグ・スクロールバー操作に伴う誤進行を抑制する。
`--fc-say-text-color`はwhisper/shoutの既定文字色の接続口で、明示したbox-colorが優先する。

## Image box background / 一枚絵の背景

Hostが構造化`boxBackground`を素材IDからblob URLへ解決し、画像デコード成功後にRendererへ送信する。
Rendererでもデコードを確認し、成功時のみ内部クラス`.fc-say-box-image`と内部変数`--fc-say-box-image`を設定。
このURL変数はContext・セーブの汎用CSS変数指定からは書き込めない予約スロットとする。
読み込み待ちの`.fc-say-box-image-requested`は画像用余白を確保し、本文を描画し直しても背景が消えない。

画像は`background-size: 100% 100%`で単純伸縮する。透過を活かすため、成功時はCSSの色面と線を隠す。
失敗時は通常のCSS枠を使う。`background-attachment: scroll`で画像はボックスの枠に付き、本文スクロールに流されない。
背景を別DOM・負のz-indexにせず、本文・クリック領域の構造を維持する。

| 作者用CSS変数                 | 共通既定値  | 用途                                         |
| ----------------------------- | ----------- | -------------------------------------------- |
| `--fc-say-image-padding`      | `2em 1.5em` | 画像の装飾を避ける本文余白                   |
| `--fc-say-image-aspect-ratio` | `auto`      | main枠の希望比率。長文や最小高さが優先される |

`src/renderer/game.css`を公式デモの作品設定用に追加。提供画像に合わせてmainを3:1とし、画面幅に応じた余白を設定する。
作者はこのファイルをビルド時に編集できる。外部CSSをシナリオから読み込む機構ではない。
fitは本文サイズに従うため画像も変形する。今回の単純伸縮で角を維持する保証はなく、9スライス方式は後述の別kindで扱う。
素材の保護はsayノード単位とし、共有画像・準備中のバッチも数える。表示確定前の所有者更新は行わず、
破棄バッチは仮保護を解除する。台詞の置換・clear・remove・リセットで不要な保護を解除する。

## Nine-slice box background / 9スライス背景

`boxBackground.kind=nineSlice`も同じHost素材準備・所有者・保存復元の経路を使用する。
成功時の`.fc-say-box-nine-requested`は配置とスクロールを確保する。
`.fc-say-box-nine`は表示領域に枠が収まる間だけ付く内部クラス。
一枚絵のimage用余白・aspect-ratio設定を継承しない。

背景専用の`::before`に`border-image`を描き、四方向のsliceと共通倍率でborder-image-widthを生成する。
中央はfill、辺はstretch、outsetは0。疑似要素はpointer-events:noneで本文より奥の局所stacking
contextに閉じる。 この方式では`::before`を背景専用に予約する。本文DOMの追加・置換は行わない。
作者は該当クラスに`transform`等で別の描画基準を作る場合、スクロールと位置の整合も確認する。

`--fc-say-nine-image/slice/widths/x/y/width/height`はRenderer専用値。
`--fc-say-nine-`接頭辞全体を汎用cssVarsで書込禁止にし、URL/数値は検証済みdescriptorからだけ生成する。
ResizeObserverでスクロールバーを除く表示寸法から実効倍率を計算し、scrollイベントで背景位置を補正する。
角・辺で別々に丸めず共通倍率を使う。背景切替・remove・clear・置換で監視とlistenerを解除する。
希望倍率でも収まらない場合は共通0.5まで縮小し、それより小さくする必要があればCSS枠へ戻す。
0寸法中は画像描画を保留し、サイズ復帰時に再判定する。

文字余白は`--fc-say-box-padding`で独立して設定する。分割幅を自動的にpaddingへ足さない。
main/fitとも本文の高さを表示領域の90%までにし、超過分はスクロール。
公式デモのgame.cssでは提供画像の名札を避ける余白と希望最小高さを設定する。
作者が別素材を使用する際はこれらを調整する。中央模様の歪みや枠との接続は素材側で対応する。

九等分指定（slice省略）の補助クラスは`.fc-say-box-nine-thirds`。
公式デモの1254px素材は50%でも内側419×419 CSS pxが必要なため、このクラスのmainには
希望最小高さ`max(18em, 422px)`を設定する。画面高90%の上限は維持する。
モニターの物理解像度ではなく、実際のボックスのCSS px寸法で描画可否を判定する。

## Text appearance effects / 文字出現演出

`.fc-text-effect-fade`はRendererが検証済みfade指定と正のintervalを受けたsayにだけ付ける。
`.fc-text-unit-visible`の出現時に`fc-text-fade-in`でopacityを0から1へ変化させる。
ルビはruby全体が一つの表示単位。レイアウト寸法は変えない。
内部変数`--fc-text-effect-duration`はRendererだけが設定し、汎用cssVarsでは書込禁止。
この時間はJSの演出完了時計と共用する。作者はgame.cssでkeyframes/easingを調整できるが、
durationはこの変数、delay=0、iteration-count=1を維持し、独自時間や無限反復を指定しない。

最後の文字が出現しても`.fc-text-complete`へ即座に切り替えず、実際の出現時刻＋演出時間まで保持する。
クリックでの強制完成と自然完了はいずれもanimation/transitionを解除しopacity:1に固定する。
animationendには依存しない。reduced-motion・ロード・表示単位上限超過等は完成表示で演出を再生しない。
公開CSSから独自に演出クラスを足すと復元の契約を破るため、演出選択は検証済みdescriptorを通す。

## Host system menu

公式保存ロードメニューはRendererの5層の外、Host文書に置く。
app.cssの.fc-system-menu/.fc-system-menu-buttonと--fc-menu-*を装飾接続口とし、
Rendererのgame.cssやRenderCommandへメニューDOMを持ち込まない。
表示を差し替えてもSessionActionsとSystemMenuControllerの操作・進行ゲートを共用する。
詳細は[SYSTEM_MENU](./SYSTEM_MENU.md)を参照。
