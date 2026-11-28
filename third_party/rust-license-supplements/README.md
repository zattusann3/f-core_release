# Rustライセンスの補完原本

クレートの配布アーカイブにリポジトリ全体のライセンスが含まれない場合の補完用。
`manifest.json`は対象クレートの名前・版・リポジトリ・コミット、原本URLとSHA-256を記録する。
上流のコミットは`.cargo_vcs_info.json`から取得したもの。
`scripts/rust_notices.py`はCargo.lockと元の.crateのハッシュを照合し、このコミットと補完本文も検証する。

- Dropboxのalloc-stdlib、Tauriのtauri-pluginは同じコミットのルートのライセンスを保存。
- objc2系は同じコミットのLICENSE.mdを保存。ここには本文へのリンクとApple SDK由来に関する
  上流の説明があるため、その説明も保持する。MIT全文はcommon/MIT.txtの標準テンプレートを補足。
  原本にない著作権者や年を捏造せず、作者情報はCargo metadataの値を別途表示する。
  テンプレートの`<year>`等は実際の著作権表示ではない。
- selectorsは同じ版のlib.rsにあるMPL通知を保持し、MPL全文も補足する。
  隣の別クレートのMIT/Apacheライセンスをselectorsへ流用しない。
- siphasherはCOPYINGの作者・著作権表示を保持し、リンクだけだったMIT本文を
  common/MIT.txtで補足する。
- common/MIT.txtは使用中のRust 1.94.1のshare/doc/rust/licenses/MIT.txtから取得した標準本文。
  common/MPL-2.0.txtはcssparser 0.37.0のLICENSEに同梱されたMPL 2.0本文。
  本文の基準ページはそれぞれ[OSI MIT](https://opensource.org/license/mit)と
  [Mozilla MPL](https://www.mozilla.org/MPL/2.0/)。

補完原本も元のライセンスを維持する。f-coreのMITライセンスへ変更しない。
依存更新で新しい版になった際は、その版の原本を確認してmanifestを更新する。
