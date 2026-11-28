# 公式メニューと独自UI

右上の「メニュー」、右クリック、Escで開閉します。iframe内にフォーカスがあってもEscを利用できます。
保存先はスロット1で上書き。保存・ロード後も開いたまま結果を表示し、「閉じる」でゲームへ戻ります。
ゲーム未開始でもロード可能、保存は開始後のみです。セーブなし・失敗もメニュー内に表示します。
処理中の操作は無効になります。

メニュー中は台詞の進行、選択肢入力、wait完了による自動進行を止めます。
瞬き・文字フェード・音声は継続します。全演出の一時停止機能ではありません。
メニューを閉じると有効なwait完了を処理します。ロード時は古いwait完了を破棄します。

## 作者設定

src/host/config.tsは信頼済みのビルド時設定です。

```ts
systemMenu: {
  enabled: true,
  showButton: true,
  shortcuts: { contextMenu: true, escape: true }
}
```

enabled=falseで公式UIと入口を取り付けません。showButton=falseはボタンだけ非表示。
全入口を無効化する場合、作者が独自入口を提供します。シナリオからの任意UI実行は追加していません。

## 差し替え方

- src/host/session_actions.ts: UI非依存のsave/load。成功・busy・未開始・セーブなし・失敗を返します。
  StoragePortやセーブ形式はHostの注入するhookに閉じ、ここでDOMを扱いません。
- src/host/system_menu.ts: 開閉、処理状態、操作結果、進行抑止。UIに状態を購読させます。
- src/host/system_menu_view.ts: 公式dialogと入口ボタン。別のViewへ交換できます。
- src/main.ts: StoragePort/セッション/復元/進行ゲートと各部品を結ぶcomposition rootです。

独自UIはmain.tsのmountSystemMenu呼出しを自分のmountへ置き換え、同じcontrollerを渡します。
保存ロードだけが必要なら同じSessionActionsを使います。既存処理のコピーは不要です。
Viewは購読・イベント・DOMをdisposeし、controllerもdisposeしてください。
実行中のストレージ操作はUI破棄で中断せず、操作ロックは完了まで残します。
スロット追加は共通操作側のAPI拡張、メニュー装飾はView/CSSだけの変更として扱います。

## CSSと入力境界

Hostのapp.cssに.fc-system-menu-button、.fc-system-menu、::backdropを定義。
--fc-menu-button-top/right、--fc-menu-background/color/borderを作品のHost CSSで調整できます。
Renderer内のgame.cssは別文書なので、Hostメニューの装飾には使いません。

Host発行のinputEpochをstepとchoiceへ付け、開閉・保存操作・描画更新で世代を更新します。
Rendererはfcore.inputState（inputEpochとblocked）を受けて入力を抑止し、Hostも同じ条件で拒否します。
古い世代の入力を再送しません。iframeの開閉意図は固定のsource=escape/contextMenuだけを受理します。
任意の保存データやスロット指定はiframeから受け取りません。

シナリオのホットリロードや開始はメニュー/保存操作中には受け付けません。
UI表示中に編集したシナリオを反映したい場合は、閉じた後に変更し直すか開発用の開始操作を使います。

未開始ロードでも開始後ロードでも同じ文字色になるよう、メッセージ層の
--fc-text-colorをHostのmessageTextColorとして保存・復元します。
旧セーブには色が記録されていないため白を既定値とします。旧セーブで任意の変更色を再現することはできません。
