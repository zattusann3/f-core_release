# f-core Runtime Plugin Authoring / ランタイムプラグイン作成

This directory contains official f-core runtime plugins.\
このディレクトリは、f-core の公式ランタイムプラグインを置く場所です。

When creating a new plugin, copy `_template.ts.example` to `<opName>.ts`. `opName` must match
`^[a-z0-9_]+$`.\
新しいプラグインを作るときは、`_template.ts.example` をコピーして `<opName>.ts`
を作成してください。`opName` は `^[a-z0-9_]+$` に一致する名前にします。

## File Header / ファイル上部コメント

Each plugin file should start with at least the following items.\
各プラグインファイルの上部には、最低限以下を書きます。

- Command name / コマンド名
- Scenario usage / シナリオでの使用例
- Args / 引数
- Renderer contract / Renderer 側の契約
- Flow behavior / フロー制御

Example / 例:

````ts
/**
 * Command / コマンド: example
 *
 * Scenario / シナリオ:
 * ```fcore:example
 * {
 *   "text": "hello"
 * }
 * ```
 *
 * Args / 引数:
 * - text: string, required / 必須
 *
 * Renderer contract / Renderer 側の契約:
 * - class / クラス: fc-example
 * - css vars / CSS変数: --fc-example-value
 *
 * Flow / フロー:
 * - Calls context.next(). / context.next() を呼びます。
 */
````

## Plugin Rules / プラグインルール

- Export `execute(context: PluginContext, args: PluginArgs)`.\
  `execute(context: PluginContext, args: PluginArgs)` を export します。
- Treat `args` as `unknown` at the plugin entrypoint and validate it with local Type Guards before
  doing any work.\
  `args` はプラグイン入口で `unknown` として扱い、処理前に独自の Type Guard で検証します。
- Do not use external validation libraries such as Zod.\
  Zod などの外部バリデーションライブラリは使いません。
- Do not use `eval`, `new Function`, or any arbitrary code execution.\
  `eval`、`new Function`、任意コード実行を使いません。
- Do not add runtime imports. Use `import type` when only types are needed.\
  runtime import は増やしません。型だけ必要な場合は `import type` を使います。
- Plugins run inside a resident Worker. Direct DOM access such as `window` or `document` is not
  available and must not be used.\
  プラグインは常駐 Worker 内で動きます。`window` や `document` などの DOM
  直接アクセスは利用できず、使ってはいけません。
- Do not use `setInterval` or `setTimeout` for state management or asynchronous loops inside the
  Worker.\
  Worker 内で `setInterval` / `setTimeout` による状態管理・非同期ループを持ってはいけません。
- Do not touch the DOM directly. Rendering must be expressed with `RenderCommand` via
  `context.ui.dispatch`.\
  DOM を直接触りません。描画は `context.ui.dispatch` で `RenderCommand` を出します。
- CSS classes must use the `fc-` prefix. CSS custom properties must use the `--fc-` prefix.\
  CSS class は `fc-` prefix、CSS custom property は `--fc-` prefix を使います。
- At most one flow action is allowed per execution: `context.next()`, `context.jump()`, or
  `context.suspend()`.\
  1回の実行で許可されるフローアクションは `context.next()` / `context.jump()` / `context.suspend()`
  のうち最大1つだけです。
- Do not depend on filesystem I/O, network access, OS operations, or external API keys.\
  ファイルI/O、ネットワーク、OS操作、外部APIキーを前提にしません。

## Registration Checklist / 登録チェックリスト

When adding a new public command plugin, update the following items.\
新規プラグインを公開コマンドとして追加する場合は、以下を更新します。

- [ ] Add `src/plugins/<opName>.ts` / `src/plugins/<opName>.ts` を追加
- [ ] Add `opName` to `src/plugin_allowlist.ts` / `src/plugin_allowlist.ts` に `opName` を追加
- [ ] Add a `?raw` import and map entry to `src/browser_plugin_sources.ts` /
      `src/browser_plugin_sources.ts` に `?raw` import と map entry を追加
- [ ] Add an entry to `WORKER_PLUGIN_FACTORIES` in `src/worker_runner.ts` / `src/worker_runner.ts`
      の `WORKER_PLUGIN_FACTORIES` に追加
- [ ] Add the public command spec to `docs/COMMANDS.md` / `docs/COMMANDS.md` に公開仕様を追加
- [ ] Add Renderer CSS to `src/renderer.css` if needed / 必要なら Renderer CSS を `src/renderer.css`
      に追加
- [ ] Add tests / テストを追加
- [ ] `FCORE_MANIFEST_PRIVATE_KEY_PKCS8_BASE64=... deno task manifest:update`
- [ ] `deno task manifest:check`
- [ ] `deno task test`
- [ ] `npm run build`

If the signing key is unavailable, the manifest cannot be updated. In that case, report that
`deno task manifest:check` fails because plugin source changed.\
署名鍵がない環境では manifest を更新できません。その場合は、プラグインソース変更により
`deno task manifest:check` が失敗することを作業報告に明記します。

## References / 参照

- `docs/PLUGIN_DEVELOPMENT.md`
- `docs/COMMANDS.md`
- `src/types.ts`
- `src/context.ts`
- `src/renderer.css`
