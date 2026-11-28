# Rustの第三者ライセンス・通知

macOS版の配布物に、Rust依存のライセンス本文・NOTICEと、必要なソースを同梱する。
f-core自体と同梱デモ素材はMITだが、第三者のライセンスをMITへ置き換えるものではない。

## 同梱内容

- `public/third-party/rust/NOTICES.txt`: 外部クレートの名前・版・作者情報・宣言とライセンス/NOTICE全文。
- `inventory.json`: Cargo.lockのハッシュ、対象CPU、各クレートと補完本文・ソースのハッシュ。
- `sources/*.crate`: MPL-2.0対象の、使用版と一致する未変更のソースアーカイブ。
- `stdlib/COPYRIGHT-library.html`と`stdlib/licenses/`: ビルドに使用するRust標準ライブラリの通知と本文。
- `public/LICENSE.txt`: f-coreと同梱デモ素材のMIT本文。
- `public/THIRD_PARTY_NOTICES.txt`: JavaScript側の通知と、上記Rust通知への案内。

これらはViteの埋込み用データに加え、Tauriのネイティブリソースとしても同梱する。
macOSではFinderの「パッケージの内容を表示」から
`Contents/Resources/_up_/public/third-party/rust/`を開ける。
ソースは`tar -xzf name-version.crate`で展開可能。アプリ実行時の通信は不要。

対象はApple Silicon/Intel MacのCargo依存グラフの和集合。
ビルド依存・proc-macroも含む保守的な一覧であり、全件が実行ファイルにリンクされるとは扱わない。
現在247件。Windows/Linux向けの一覧を生成・検証済みという意味ではない。
Tauriのビルド対象がmacOS以外の場合は停止し、Mac用の通知で他OS向け配布を通さない。
対象の識別には[Tauriのフック環境変数](https://v2.tauri.app/reference/environment-variables/)を使う。

## MPLと通知の扱い

MPL-2.0はcssparser 0.37.0、cssparser-macros 0.7.1、dtoa-short 0.3.5、
option-ext 0.2.0、selectors 0.38.0の5件。
ローカルにキャッシュされた元の.crateをCargo.lockのSHA-256と照合し、そのまま同梱する。
当プロジェクトでこれらの上流ソースを改変していない。配布先で改変する場合は通知とソースも更新する。

これは、[MozillaのMPL FAQ Q8](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)と
[MPL 2.0本文の3.1/3.2](https://www.mozilla.org/en-US/MPL/2.0/)を踏まえ、
対象ソースの入手場所とライセンスを示すための実装。
ライセンス・NOTICEの原文保持は[Apache License 2.0の4条](https://www.apache.org/licenses/LICENSE-2.0)も参照。
複数ライセンスの宣言やAND条件は省略せず、見つかった本文を保持する。

原本にライセンス本文がない・不足する16件には、同じ上流コミットの文書や標準本文等を
`third_party/rust-license-supplements/`で補完する。経緯は同ディレクトリのREADMEとmanifestを参照。
objc2系のSDK由来に関する上流の説明も保持する。
生成物の一覧は法的条件の網羅的な判定器ではなく、原本・版・同梱内容を再確認できる記録である。

## 生成・検査

```sh
npm run licenses:rust
npm run licenses:rust:check -- --offline
/usr/bin/python3 -m unittest discover -s scripts -p rust_notices_test.py -v
npm run tauri:build -- --bundles app
```

`tauri:build`のbeforeBuildCommandで生成してからVite/Tauriをビルドする。
Python 3.9以上を使用。macOSではCommand Line Toolsの`/usr/bin/python3`を使用し、
独自のPythonを使う場合だけ`FCORE_PYTHON`に実行ファイルのパスを指定する。
Pythonからネットワークへ接続する処理はない。
Cargoは未取得のロック済み依存を取得する場合がある。完全オフライン検査にはキャッシュが必要。

Rustの版が変われば、その版の標準ライブラリ通知を再生成する。
既定のrustup構成のrust-docsに含まれる文書を使用する。最小構成等で文書がない場合は
使用中のツールチェーンへ`rustup component add rust-docs`を実行してから再生成する。
異なる版の通知へ黙って代替しない。生成による差分は配布候補と一緒に保存する。

以下は生成・ビルドを失敗させる:

- 未確認のライセンス宣言、本文の欠落、未対応の依存ソース形式。
- クレートとCargo.lockのハッシュ不一致。
- 補完文書と上流コミットの不一致・補完本文のハッシュ不一致。
- 標準ライブラリの通知本文が取得できない場合。

`--check`は生成先を変更せず、本文・アーカイブ・標準ライブラリの差分や余分なファイルを検出する。
通常の生成はこのスクリプト専用の`public/third-party/rust/`内だけを更新し、不要になった生成ファイルを除く。
本文の手編集や独自ファイルの追加はこの生成先で行わない。

依存を更新したら宣言・NOTICE・追加のソース提供条件を確認し、
補完原本と確認対象の宣言を更新してから再生成する。新しい宣言を単に許可リストへ加えて通さない。

## 今回の確認結果

- 生成と`--check --offline`が成功。247件、MPLソース5件、標準ライブラリを含む20ファイル。
- 検査のテスト5件が成功（正常出力、本文改変、ソース破損、未知の宣言、他OS用ビルド）。
- 管理対象と今回追加する通知関連ファイルだけをコピーした隔離環境でApple Silicon版.appビルド成功。
- distと.appのネイティブリソース内の20ファイルは、生成元と全てSHA-256一致。
  LICENSE.txt・THIRD_PARTY_NOTICES.txtのネイティブ同梱も確認。
- 公式プラグインの署名チェックも成功。ゲーム進行や署名鍵・署名は変更していない。

検証に使用したRustは1.94.1。Intel Macの最終配布物では、そのビルドで使うRust版の通知を生成する。
