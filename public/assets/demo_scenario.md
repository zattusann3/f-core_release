Scenario comments outside labels are ignored.

{{# label: start }}
{{ @asset type="bg" src="sample.jpg" }}
{{ @effect type="color" targetId="fc-layer-message" value="#ffffff" }}

```fcore:overlay
{
  "characterId": "kuu",
  "layer": "mid",
  "parts": [
    { "part": "base", "src": "characters/Kuu/Kuu.png" },
    { "part": "eye", "src": "characters/Kuu/Kuu_blink.png" }
  ],
  "x": -180,
  "y": -20,
  "scale": 1.15,
  "flip": false
}
```

```fcore:blink
{
  "characterId": "kuu",
  "part": "eye",
  "enabled": true
}
```

新しい `overlay` と `blink` で、Kuuを表示しています。

{{# choice}}
- Waitの確認へ -> wait_demo
- 簡略タグの確認へ -> authoring_demo
- 退場・再登場の確認へ -> hide_demo
- レイヤー一括消去の確認へ -> clear_demo
- ルビの確認へ -> ruby_demo
- say装飾の確認へ -> say_style_demo
- 一文字ずつの表示の確認へ -> text_reveal_demo
- 文字フェードの確認へ -> text_fade_demo
- テキストボックスの確認へ -> say_box_demo
- 画像テキストボックスの確認へ -> say_image_demo
- 9スライステキストボックスの確認へ -> say_nine_demo
- 表情差分の確認へ -> expression_demo
- 終了へ -> end
{{ end }}
{{ end }}

{{# label: authoring_demo }}
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png
@blink kuu eye^=true

簡略タグでKuuを表示しています。画像はassetsからの相対パスで指定できます。

{{# choice}}
- 最初に戻る -> start
- 終了へ -> end
{{ end }}
{{ end }}

{{# label: hide_demo }}
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png lip^=characters/Kuu/Kuu_mouth_e.png
@blink kuu eye^=true
```fcore:overlay
{
  "characterId": "pom",
  "parts": [{ "part": "base", "src": "characters/Pom/Pom.png" }],
  "x": -200,
  "scale": 0.8
}
```

Kuuの立ち絵・瞬き・口パーツと、左側のPomを表示しています。
口パーツは削除確認用の静止画像です。

{{# choice}}
- Kuuだけ退場する -> hide_kuu
{{ end }}
{{ end }}

{{# label: hide_kuu }}
@hide kuu

Kuuの目と口もまとめて消え、Pomと背景が残れば成功です。

{{# choice}}
- Kuuを瞬き付きで再登場させる -> hide_reentry_blink
- Kuuを立ち絵だけで再登場させる（パーツ削除の確認） -> hide_reentry
{{ end }}
{{ end }}

{{# label: hide_reentry }}
@hide kuu
@char kuu base^=characters/Kuu/Kuu.png

立ち絵だけで再登場しました。この確認では瞬きしません。前の目・口パーツが残っていなければ成功です。

{{# choice}}
- 瞬き付きの再登場も確認する -> hide_reentry_blink
- もう一度確認する -> hide_demo
- 最初に戻る -> start
{{ end }}
{{ end }}

{{# label: hide_reentry_blink }}
@hide kuu
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png
@blink kuu eye^=true

目パーツを指定し直し、瞬きを有効にして再登場しました。約4.8秒ごとに瞬きします。
前の口パーツは復元していません。

{{# choice}}
- もう一度退場する -> hide_kuu
- 最初から確認する -> hide_demo
- 最初に戻る -> start
{{ end }}
{{ end }}

{{# label: clear_demo }}
@clear mid
@clear fg
{{ @asset type="bg" src="sample.jpg" }}
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png lip^=characters/Kuu/Kuu_mouth_e.png
@blink kuu eye^=true
```fcore:overlay
{
  "characterId": "pom",
  "layer": "mid",
  "parts": [{ "part": "base", "src": "characters/Pom/Pom.png" }],
  "x": -200,
  "scale": 0.8
}
```
```fcore:overlay
{
  "characterId": "pom_front",
  "layer": "fg",
  "parts": [{ "part": "base", "src": "characters/Pom/Pom.png" }],
  "x": 220,
  "scale": 0.55
}
```

中央のKuuと左のPomはmid、右の小さなPomはfgです。Kuuには瞬きと削除確認用の口画像があります。

{{# choice}}
- midをまとめて消す -> clear_mid
{{ end }}
{{ end }}

{{# label: clear_mid }}
@clear mid
@clear mid

中央と左のキャラクターが全パーツごと消え、右の小さなPomと背景が残れば成功です。
空のmidをもう一度消しても進行します。

{{# choice}}
- Kuuを瞬き付きで再登場させる -> clear_reentry
{{ end }}
{{ end }}

{{# label: clear_reentry }}
@char kuu base^=characters/Kuu/Kuu.png eye^=characters/Kuu/Kuu_blink.png
@blink kuu eye^=true

Kuuが再登場し、約4.8秒ごとに瞬きします。前の口パーツは復元していません。

{{# choice}}
- fgだけ消す -> clear_fg
{{ end }}
{{ end }}

{{# label: clear_fg }}
@clear fg

右の小さなPomだけが消え、Kuuと背景が残れば成功です。

{{# choice}}
- bgだけ消す -> clear_bg
{{ end }}
{{ end }}

{{# label: clear_bg }}
@clear bg

背景画像が消え、Kuuと台詞が残れば成功です。

{{# choice}}
- もう一度確認する -> clear_demo
- 最初に戻る -> start
{{ end }}
{{ end }}

{{# label: ruby_demo }}
@clear mid
@clear fg
|東京都《とうきょうと》|品川区《しながわく》へ、いっしょに行こう。
この行にはルビがありません。前の読みが残っていなければ成功です。
|星空《ほしぞら》を見上げる。|明日《あした》も、|良《よ》い日になりますように。
この先の文字はHTMLとして実行されず、そのまま表示されます：<b>太字にはならない</b>
閉じ忘れたルビ記号も文字のままです：|東京都品川区《とうきょうとしながわく

{{# choice}}
- もう一度確認する -> ruby_demo
- 最初に戻る -> start
{{ end }}
{{ end }}

{{# label: say_style_demo }}
@say[whisper] そっと|東京都《とうきょうと》へ向かう。
@say[shout] みんな、集合！
@say[normal,x=65,y=20] この台詞は画面の右寄り・上寄りに表示されます。
通常の台詞に戻りました。

{{# choice}}
- もう一度確認する -> say_style_demo
- 最初に戻る -> start
{{ end }}
{{ end }}

{{# label: text_reveal_demo }}
文字送り中にクリックすると全文表示だけを行い、もう一度クリックすると次の台詞へ進みます。「次へ」ボタンでも同じです。
@say[normal,interval=80] この台詞を表示している間に一度クリックして、全文が見えることを確認してください。自然に全文が出た場合も、次の操作まで進みません。
@say[whisper,x=50,interval=100,y=60] |東京都《とうきょうと》へ。が・👩‍👩‍👧‍👦も途中で分かれず表示されます。
次は保存の確認用にゆっくり表示します。途中で「保存」、続いて「読込」を押すと、その台詞がルビ・装飾・配置を保ったまま全文表示されます。
@say[normal,x=50,y=40,interval=300] |星空《ほしぞら》を見上げながら、この台詞の途中で保存してみてください。読込後は文字送りを繰り返さず、全文が表示されます。
@say[shout,interval=0] 速度0は即時表示！
普通の台詞も、従来どおり即時表示です。

{{# choice}}
- もう一度確認する -> text_reveal_demo
- 最初に戻る -> start
{{ end }}
{{ end }}

{{# label: wait_demo }}
{{ @effect type="shake" targetId="fc-layer-message" value="0" }}

```fcore:wait
{
  "target": "animation",
  "characterId": "kuu",
  "part": "eye",
  "timeout": 1000
}
```

Waitが完了しました。止まらずにこのメッセージが出れば成功です。

{{# choice}}
- 最初に戻る -> start
- 表情差分の確認へ -> expression_demo
- 終了へ -> end
{{ end }}
{{ end }}

{{# label: expression_demo }}

```fcore:overlay
{
  "characterId": "kuu",
  "layer": "mid",
  "parts": [
    { "part": "base", "src": "characters/Kuu/Kuu.png" },
    { "part": "eye", "src": "characters/Kuu/Kuu_mouth_e.png" }
  ],
  "x": 130,
  "y": -20,
  "scale": 1.25,
  "flip": true
}
```

```fcore:blink
{
  "characterId": "kuu",
  "part": "eye",
  "enabled": false
}
```

Kuuのパーツを差し替えました。`overlay` は同じ `characterId` と `part` を更新できます。

{{# choice}}
- Pomを表示する -> pom_demo
- Waitの確認へ -> wait_demo
- 終了へ -> end
{{ end }}
{{ end }}

{{# label: pom_demo }}

```fcore:overlay
{
  "characterId": "pom",
  "layer": "fg",
  "parts": [
    { "part": "base", "src": "characters/Pom/Pom.png" }
  ],
  "x": -200,
  "y": -10,
  "scale": 0.9,
  "flip": false
}
```

Pomを前景レイヤーに追加しました。Kuuと別の `characterId` なので同時に表示できます。

{{# choice}}
- Kuuの表情に戻る -> expression_demo
- 最初に戻る -> start
- 終了へ -> end
{{ end }}
{{ end }}

{{# label: end }}
{{ @effect type="shake" targetId="fc-layer-message" value="0" }}
{{ @effect type="color" targetId="fc-layer-message" value="#ffffff" }}
Done.

{{# choice}}
- 最初に戻る -> start
{{ end }}
{{ end }}


{{# label: say_box_demo }}
@say[normal,box=main,interval=60] 画面下部の標準テキストボックスです。|東京都《とうきょうと》へ。文字送り中も枠の寸法は変わりません。一度クリックで全文、次の操作で次へ進みます。
@say[whisper,box=fit,x=50,y=40,interval=80] 小さな枠も、|台詞《せりふ》に合わせて表示できます。
@say[shout,box=main] 大きな文字と枠も組み合わせられます！
@say[normal,box=main,interval=250] 保存・読込を確認する台詞です。途中で保存して読み込んでも、この枠と本文が全文表示で戻ります。
@say[normal,box=none] 枠なしへ戻りました。次の長文は、ウィンドウを小さくしてスクロールを確認してください。
@say[normal,box=main] 長文のスクロール確認です。狭い画面でも最後まで読めることを確認してください。第一の目印。読みやすい大きさや余白は、作者がCSSで調整できます。第二の目印。文字の背景は個々のボックスに付き、他のボックスの設定とは独立します。第三の目印。将来の複数ボックスでも、この表示スタイルを利用する方針です。第四の目印。ルビや文字送りも同じ本文の描画機構を使います。第五の目印。スクロールやドラッグの直後には、誤って次の台詞へ進まないようにしています。第六の目印。画面サイズを変えたときの幅と高さも確認してください。第七の目印。スクロール後、少し待ってから普通にクリックすると次へ進めます。最終の目印。ここが長文の末尾です。
通常の台詞でも枠は引き継がれません。確認完了です。
{{# choice }}
- もう一度確認する -> say_box_demo
- 最初へ -> start
{{ end }}
{{ end }}


{{# label: say_image_demo }}
@say[normal,box=main,boxImage=ui/message-frame-blue.png,interval=60] ご用意いただいた透過PNGのテキストボックスです。|東京都《とうきょうと》へ。枠外にはゲーム画面が見えます。左上の装飾は画像の一部で、名前表示は今回追加していません。
@say[whisper,box=fit,x=50,y=45,boxImage=ui/message-frame-blue.png,interval=80] 小さな枠でも使えます。
@say[normal,box=main,boxImage=ui/message-frame-blue.png,interval=250] この台詞の途中で保存して読み込むと、画像枠と本文が全文表示で戻ります。Kuuの立ち絵も維持されます。
@say[normal,box=main] 通常のCSS枠に戻りました。前の画像の設定は残りません。
@say[normal,box=main,boxImage=ui/missing-frame.png] 存在しない画像を指定した場合も、CSS枠で台詞を表示します。進行操作を確認してください。
通常の枠なし表示に戻りました。
{{# choice }}
- もう一度確認する -> say_image_demo
- 最初へ -> start
{{ end }}
{{ end }}

{{# label: say_nine_demo }}
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=0.5,interval=60] 9スライスの枠です。名札を左上に収め、角と枠の厚みを共通倍率で描きます。|東京都《とうきょうと》へ。画面を狭めると、入りきらない場合はCSS枠に戻ります。
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=1,interval=150] 希望倍率は1です。ボックスの寸法に合わせて全ての角と枠が一緒に縮小します。この途中で保存してロードすると、枠と本文が復元されます。Kuuも維持されます。
@say[whisper,box=fit,x=50,y=45,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=0.5] 小さな枠。入りきらなければCSS枠です。
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png] 九等分の例です。この素材は50％でも枠の内側に縦横419 CSS px以上が必要です。デモでは高さを確保していますが、小さい画面ではCSS枠に戻ります。名札が分割線をまたぐため、この素材には手動分割の方が適しています。
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=0.5] 長文スクロール確認。枠がスクロールと一緒に流れず、本文だけを読めることを確認してください。長い文章を表示します。春夏秋冬、それぞれの季節に物語があります。朝から夜まで歩き、街を巡ります。知らない道を曲がると、新しい景色が見えます。長い文章を表示します。春夏秋冬、それぞれの季節に物語があります。朝から夜まで歩き、街を巡ります。知らない道を曲がると、新しい景色が見えます。長い文章を表示します。春夏秋冬、それぞれの季節に物語があります。朝から夜まで歩き、街を巡ります。知らない道を曲がると、新しい景色が見えます。
@say[normal,box=main,boxImage=ui/message-frame-blue.png] 一枚絵へ戻しました。
@say[normal,box=main] 通常のCSS枠へ戻しました。
{{# choice }}
- もう一度確認する -> say_nine_demo
- スタートへ -> start
{{ end }}
{{ end }}


{{# label: text_fade_demo }}
@say[normal,box=main,interval=80,effect=fade] 文字がふわっと現れます。|東京都《とうきょうと》のルビも親文字と一緒に表示します。途中のクリックは全文を完成させ、次のクリックで進みます。
@say[normal,box=main,interval=120,effect=fade,effectDuration=1200] 最後の「終」までフェードします。出揃ってからも演出中なら最初のクリックは完成だけに使います。終
@say[whisper,box=fit,x=50,y=45,interval=100,effect=fade,effectDuration=400] 小さな枠にもフェード。👩‍👩‍👧‍👦
@say[normal,box=main,boxImage=ui/message-frame-blue.png,interval=80,effect=fade] 一枚絵の枠でも、背景を消さずに本文をフェードします。
@say[normal,box=main,boxNineSlice=ui/message-frame-nine.png,boxSlice=180:100:180:470,boxScale=0.5,interval=150,effect=fade,effectDuration=500] 9スライスとの併用。この表示中に保存してロードすると、演出を再開せず全文を完成表示します。Kuuと枠も維持されます。
@say[normal,box=main,interval=80,effect=none] 演出なしの従来の文字送りです。
@say[normal,box=main] 全文即時表示に戻りました。前のフェード設定は引き継ぎません。
{{# choice }}
- もう一度確認する -> text_fade_demo
- 最初へ -> start
{{ end }}
{{ end }}
