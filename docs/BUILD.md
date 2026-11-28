# macOS版のビルドと起動

このDeveloper Previewはソースからビルドして使います。
Intel Mac/macOS 13.7.8で開発起動、単独.appの起動、保存ロード、終了・再起動後のロードを確認済みです。
Windows/Linuxの同等の検証は完了していません。
通知生成の対応対象もmacOSのみのため、他OS向けの配布ビルドは現在停止します。

## 必要なもの

- Node.js 20以上、npm。
- Rust 1.90以上とCargo。古い場合は`rustup update stable`で更新。
- Apple Command Line Tools（`xcode-select -p`で確認）。
- Python 3.9以上。通常はCommand Line Toolsの`/usr/bin/python3`を使用。
- 使用中のRustツールチェーンのrust-docs。通知生成に必要です。
  最小構成等で不足していたら`rustup component add rust-docs`で追加。
- Deno 2.6以上（テストとプラグイン署名検査に使用）。

## ソース取得・検査

```sh
git clone https://github.com/zattusann3/f-core_release.git
cd f-core_release
git checkout v0.1.0-beta.2
npm ci
deno task manifest:check
deno task test
```

デモの素材と署名済みプラグインを同梱しています。署名秘密鍵や別途の素材取得は不要です。

## 開発起動

```sh
npm run tauri:dev
```

古いWebKitがEd25519に非対応の場合も、固定版の同梱検証ライブラリで同じ署名を検証します。
署名検証を無効化する手順は不要です。

## 単独.appのビルド

```sh
npm run tauri:build -- --bundles app
```

Rust依存の通知・ソースを自動生成してからビルドします。
Rustの版が変わると、標準ライブラリの通知もその版に合わせて変わります。
生成物の差分は配布対象と一緒に保存してください。

通常の出力先は`src-tauri/target/release/bundle/macos/f-core-host.app`。
実際の出力先はビルド完了時の表示を確認してください。
Intel MacでビルドすればIntel向け、Apple SiliconでビルドすればApple Silicon向けです。
本手順で署名・公証済みの一般配布物が自動的にできるとは扱いません。

起動中の開発サーバーを終了し、.appを別の場所へコピーしてFinderから開きます。
右上のボタン、右クリック、Escで公式メニューを開き、保存とロードを試せます。
ゲーム未開始では保存は無効ですが、ロードは使えます。

## 動作確認と配布素材

- 画像・瞬き・ルビ・文字送り・文字フェード・テキストボックスが表示される。
- 保存後、別の台詞に進んでロードすると台詞・枠・立ち絵が戻る。
- アプリ終了・再起動後も保存したデータをロードできる。

画像欠損デモの`ui/missing-frame.png`は意図的に同梱していません。
9スライスは最小倍率でも収まらない画面ではCSS枠へ戻ります。
保存は音声再生位置や演出途中時刻まで揃える完全復元ではなく、台詞は全文で復元します。

独自素材を足した作業フォルダのビルドには、その素材も入ることがあります。
配布用はクリーンなクローンから作り、[素材一覧](./DEMO_ASSETS.md)と
[第三者ライセンス](./THIRD_PARTY_LICENSES.md)の同梱内容を確認してください。
