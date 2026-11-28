# デモ同梱素材

Kuu・Pomは作者がAI生成した画像で、作者から本デモへの同梱・GitHubへの登録を許可されたものです。
今回追加するのは実際にデモが参照する4枚だけです。

| パス（public/assets基準）      | 用途                      |
| ------------------------------ | ------------------------- |
| characters/Kuu/Kuu.png         | Kuuの立ち絵               |
| characters/Kuu/Kuu_blink.png   | 瞬きパーツ                |
| characters/Kuu/Kuu_mouth_e.png | パーツ交換・消去確認      |
| characters/Pom/Pom.png         | Pomの立ち絵               |
| ui/message-frame-blue.png      | 一枚絵テキストボックス    |
| ui/message-frame-nine.png      | 9スライステキストボックス |
| sample.jpg                     | 背景                      |
| demo_scenario.md               | デモシナリオ              |

Pomの未使用表情、ローカルのBGM/SE/Voice、旧JPEG枠、.DS_Storeは追加しません。
ui/missing-frame.pngは失敗確認専用の参照です。補完しないでください。
上記の同梱画像とデモシナリオは、作者の指定によりコードと同じMIT Licenseで提供します。
再利用・改変・再配布にはリポジトリの[LICENSE](../LICENSE)が適用されます。
配布アプリにも同じライセンス本文を含めます（`public/LICENSE.txt`）。
この指定はGit管理外のローカル素材には適用しません。

## 配布物への混入防止

.gitignoreはビルドの除外規則ではありません。Viteはpublicをコピーし、Tauriは
public/assets/**/*をリソース対象にしています。ローカル作業ディレクトリからの直接ビルドには
Git管理外の素材も入る可能性があります。
配布確認は新しいクローンから行い、上記の素材だけがあることを確認してください。
アプリやdistへの梱包を確認するまで、配布内容を監査済みとは扱いません。
