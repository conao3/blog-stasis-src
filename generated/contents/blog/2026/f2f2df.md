Title: 検証に通ったJSONの制約をそのまま証明として使えるLean 4のPydantic風ライブラリLeandanticを作った
Date: 2026-12-20 09:17
Updated: 2026-12-20 09:17
Draft: true
Tags: lean formal-verification pydantic json json-schema validation release lean-leandantic webassembly lean-leanfran lean-leanassay clojure-clantic testing mutation-testing


Lean 4で外部のJSONを受け取るとき、標準の `deriving FromJson` だけではエラーが1件ずつしか分からず既定値つきのフィールドを省いた入力も通りません。
通過した値も素の `Nat` や `String` のままなので、後続の関数で範囲やフィールド間の条件をもう一度検査する手間がかかります。

そこでPydanticや自作のClojureライブラリ [clantic](/blog/2026/dfce8d) に倣い、1つの `model` 宣言から、構造体、すべてのエラーをまとめて返すバリデータ、エンコーダ、Draft 2020-12のJSON Schemaまで生成するライブラリLeandanticを作りました。
検証に通った値には制約の証明がそのまま型に残るので、後続のLeanの関数や定理で再検査せずに使えます。

リポジトリは [conao3/lean-leandantic](https://github.com/conao3/lean-leandantic) で、ライセンスはApache-2.0です。
本体は外部パッケージに依存せずLean 4標準ライブラリだけで動き、この記事では `v0.1.0` とLean 4.35.0を使って使い方と仕組みを紹介します。

同じLeanモデルをWasmにコンパイルした [ブラウザデモ](https://sample.conao3.com/leandantic/) も公開しています。
インストールなしで手元から試せます。

<div class="github-card" data-repo="conao3/lean-leandantic"><a href="https://github.com/conao3/lean-leandantic"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-leandantic</strong></span></span><span class="github-card-description">Pydantic-style validation, structured errors and JSON Schema in Lean 4</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/f2f2df-demo.png)


# 導入と基本的な使い方

Lean 4.35.0のプロジェクトへ入れるには `lakefile.toml` に依存を追加します。
続けて `lake update` と `lake build` を実行すれば準備完了です。

```toml
[[require]]
name = "leandantic"
git = "https://github.com/conao3/lean-leandantic"
rev = "v0.1.0"
```

`open scoped Leandantic.Syntax` を開くと `model` 宣言で構造体とバリデータをまとめて定義できます。

```lean
import Leandantic
open Leandantic
open scoped Leandantic.Syntax

model User (derive := true) where
  name : String (minLength := 1)
  age : Nat (ge := 18) (le := 120)
  admin : Bool := false

#eval User.validateJson r#"{"name":"Ada","age":"36"}"#
-- Except.ok { name := "Ada", age := 36, admin := false }

example (u : User) : 18 ≤ u.age.val ∧ u.age.val ≤ 120 := u.age.property
```

既定の緩いモードでは文字列の `"36"` が数値の `36` へ変換され、省略した `admin` にも既定値の `false` が補われます。

同じフィールドを標準の `deriving FromJson` の構造体で定義して `{"name":"Ada","age":36}` を渡すと、 `admin` に既定値があっても `Bool expected` で失敗します。
18以上といった範囲制約も型には書けません。

異常な入力 `{"name":42,"age":17,"admin":"maybe"}` を渡すと `deriving FromJson` は最初の `name` の1件だけで止まりますが、Leandanticは3か所の不備を位置とコード付きで一度に返します。
冒頭のブラウザデモの入力欄へ貼り付けた画面も同じ入力を使っています。

```text
3 validation errors for User
name
  Input should be a valid string [code=string_type]
age
  Input should be greater than or equal to 18 [code=greater_than_equal]
admin
  Input should be a valid boolean, unable to interpret input [code=bool_parsing]
```


# 検証に通った値の型に証明が残る

`Nat (ge := 18) (le := 120)` や `String (minLength := 1)` のように範囲を書いたフィールドはLeanの部分型 `Subtype` として生成されます。
部分型は値 `.val` と条件を満たす証明 `.property` の組なので、 `User` を受け取った先の関数では `u.age.property` がそのまま `18 ≤ u.age.val ∧ u.age.val ≤ 120` の証明になります。

TypeScriptのbrand型やScalaのrefined型でも検証済みのタグを型に付けられますが、Leandanticのフィールドには命題の証明項そのものが残ります。
整数の線形な不等式を自動で解くタクティクの `omega` などへそのまま渡せるので、後続の関数で範囲を調べ直す必要がありません。

複数フィールドにまたがる条件は `where` 節で書けます。
次の `Stay` モデルでは `as "check_out"` でJSON側のキー名を変え、 `where "invalid_range" at departure` でチェックインとチェックアウトの前後関係を宣言しています。

`Stay.validateJsonChecked` が返す `Stay.Checked` は `Stay` の値と `arrival < departure` の証明を組にした部分型なので、宿泊日数を計算する `nights` 関数では再検査なしで1泊以上であることを証明できます。

```lean
model Stay (strict := true, extra := .forbid) where
  arrival : Nat
  departure as "check_out" : Nat
  where "invalid_range" at departure : (fun s => s.arrival < s.departure) =>
    "Departure must be after arrival"

def nights (s : Stay.Checked) : { n : Nat // 0 < n } :=
  ⟨s.val.departure - s.val.arrival, by
    have h : s.val.arrival < s.val.departure := s.property
    omega⟩

#eval (Stay.validateJsonChecked r#"{"arrival":3,"check_out":7}"#).map fun s => (nights s).val
-- Except.ok 4
```

条件に反する `{"arrival":4,"check_out":3}` を渡すと `as "check_out"` で指定したキー名にエラーが付きます。
返ったエラー `e` に `e.errors.map ErrorDetail.pointer` を呼ぶと、RFC 6901のJSON Pointerとして `#["/check_out"]` が返ります。

```text
1 validation error for Stay
check_out
  Departure must be after arrival [code=invalid_range]
```

なお `as "check_out"` のような別名が他フィールドと重複したり、リテラル既定値が範囲外だったりする場合はコンパイル時にエラーで止まります。


# JSON Schema出力と入力境界向けの機能

宣言したモデルからDraft 2020-12のJSON Schemaも生成できます。
先ほどの `Stay` で `Stay.jsonSchemaString` を呼ぶと次のスキーマが出ます。

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false,
  "properties": {
    "arrival": {
      "minimum": 0,
      "type": "integer"
    },
    "check_out": {
      "minimum": 0,
      "type": "integer"
    }
  },
  "required": [
    "arrival",
    "check_out"
  ],
  "title": "Stay",
  "type": "object"
}
```

ただしJSON Schemaには `where` の相関条件や緩い変換と厳格モードの数値差までは表現されないため、スキーマとバリデータは同値ではありません。

モデルのオプションや補助機能もPydanticに近い使い勝手で揃えています。
`strict := true` で暗黙変換を切り、 `extra := .forbid` で未知キーを拒否でき、モデルを定義せずに単独値や配列を検証したいときは `TypeAdapter` を使えます。

なお厳格モードの整数解釈はパース後の `Lean.JsonNumber` で小数点以下の桁数が0であることを要求するため、 `1e2` や `2.4e1` は受理する一方 `24.0` や `240e-1` は拒否します。

エラーの種類名と英語メッセージはPydanticに合わせていますが、キー名は `type` ではなく `code` で、未知キーの方針も `.ignore` と `.forbid` の2つだけです。

`Codec.bool` の緩い変換は `"true"` と `"false"` のみを受理します。
Pydanticが通す `"yes"` や `"on"` や `"True"` は拒否します。

標準の `Lean.Json.parse` は大きな指数を持つ数値で10の累乗を展開します。
手元の1回の計測では `1e999999999` を渡すと約14.8秒と最大メモリ約3.1GiBを消費しました。

Leandanticはパース前に `JsonLimits` で入力文字列を走査し、既定でサイズ8MiB、ネスト深さ128、仮数4,096桁、指数絶対値400を超えると `json_exponent_too_large` などで即座に拒否します。
上限を変えたいときは `T.validateJsonWith` に `JsonLimits` を渡します。

オブジェクトの重複キーは `Lean.Json.parse` と同じく既定で後勝ちですが、 `T.validateJsonWithOptions { rejectDuplicateKeys := true }` を呼ぶと `{"name":"Ada","age":18,"age":20,"admin":true}` のような重複を `json_duplicate_key` で拒否できます。
また既定のエラー出力には問題となった入力値を含めないため、デバッグで表示したいときは `render (withInput := true)` を明示して呼びます。


# 証明が保証する範囲と制約

Leanでは `partial` を付けた関数は停止性の証明を省ける代わりに、定理の中で中身を展開できません。
標準の `Lean.Json.parse` や重複キー拒否用の自前パーサ、自前レンダラの `JsonOutput.render` はこの `partial` なので、一般のJSON文字列を読み戻す定理を直接は書けません。

そこでLeandanticでは、 `Lean.Json` の値どうしの往復と、空白や `\uXXXX` エスケープを持たない専用文法での文字列往復の2つに分けて証明しています。

![img](../../../../resources/public/img/f2f2df-guarantee-flow.svg)

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">保証の対象</th>
<th scope="col" class="org-left">仕組みと範囲</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">フィールド範囲の <code>Subtype</code></td>
<td class="org-left">モデル生成時に部分型となり、値を持てば範囲条件の証明が型に残る</td>
</tr>

<tr>
<td class="org-left"><code>where</code> の <code>Checked</code></td>
<td class="org-left"><code>validateJsonChecked</code> を通したときだけ相関条件の証明つき値を得る</td>
</tr>

<tr>
<td class="org-left"><code>Lean.Json</code> 値レベルの往復</td>
<td class="org-left"><code>where</code> のないモデルはすべての値で、 <code>where</code> があれば条件を満たす値で <code>dumpJsonValue</code> が返す <code>Lean.Json</code> 値の往復を証明</td>
</tr>

<tr>
<td class="org-left">専用文法の <code>dumpVerified?</code> と <code>validateVerified</code></td>
<td class="org-left"><code>some s</code> を返したときに専用パーサで元の値へ戻る定理 <code>Model.validateVerified_dumpVerified</code> がある</td>
</tr>

<tr>
<td class="org-left">通常経路の <code>validateJson (dumpJson a)</code></td>
<td class="org-left">パーサが文字列 <code>dumpJson a</code> を元の <code>Lean.Json</code> 値へ戻すことを仮定に置いた補題があり、実行時の挙動はテストで確認</td>
</tr>
</tbody>
</table>

専用文法のエンコーダ `Model.dumpVerified?` が出力した文字列は、専用パーサ `VerifiedJson.validateVerified` で元の値へ戻ることを定理として示せます。

```lean
example (u : User) {s : String} (h : Model.dumpVerified? u = some s) :
    VerifiedJson.validateVerified s = .ok u :=
  Model.validateVerified_dumpVerified u h
```

`Model.dumpVerified?` は出力の前に、専用文法の値から作り直した `Lean.Json` が元の値と一致するかを実行時に調べ、一致しなければ `none` を返します。
`Json` の `BEq` では等式の証明にならないので、オブジェクトを保持する平衡木の形とサイズのキャッシュまで比べています。

そのため戻り値は `Option String` になっており、 `some` を必ず返すという定理はありません。
`U+0020` 未満の制御文字のうち `\n` と `\r` と `\t` 以外、たとえば `U+0001` を含む文字列では `none` を返します。

冒頭の `"Ada"` と `36` の `User` を `u` とすると、 `u.dumpJson` は辞書順の `{"admin":false,"age":36,"name":"Ada"}` を出しますが、 `Model.dumpVerified? u` は `some "{\"age\":36,\"admin\":false,\"name\":\"Ada\"}"` となりキー順が異なります。
仮数-120で小数点以下2桁の `Lean.JsonNumber` も `dumpJson` では `-1.20` になる一方、 `dumpVerified?` では `some "-120e-2"` になります。

専用パーサは空白が1つ入るだけで失敗し入力制限や重複キー拒否も通らないため、信頼できない外部入力には通常の `validateJson` を使います。

数値変換のうち `24.0` や `2400e-2` を `24` と読む `decimalNat?` には必要十分条件 `decimalNat?_iff` を証明しています。
定理が実装の変更を検出できるかを調べる変異テストツールの [leanassay](/blog/2026/586347) で23件の変異がすべて検出されることも確認済みです。

制約として、 `Stay` 型自体は `def badStay : Stay := { arrival := 4, departure := 3 }` のように手で作れるので、 `where` の証明は `Stay.Checked` 経由でのみ得られます。
また `where` つきモデルを別のモデルのフィールドやリストへ入れ子にした場合、実行時に検査は走りますが外側のモデルには `Checked` 型が生成されません。

現時点では `Float` と `inductive` の直和型は未対応です。
範囲略記は `Nat` と `String` に限られます。

先行するLean 4ライブラリには [predictable-machines/lean4-json-schema](https://github.com/predictable-machines/lean4-json-schema) の `v0.2.4` があります。

あちらは `deriving HasJSONSchema` で構造体や帰納型からJSON Schemaを導出し、同名の `validateJson` で合否だけを返します。
あわせて標準の `toJson` の出力がスキーマに適合することを証明します。

型つきの値へ復号しながらすべてのエラーを蓄積し、検証後の値に部分型で証明を持たせるLeandanticとは向きが異なります。


# ブラウザデモの仕組み

冒頭で紹介した [sample.conao3.com/leandantic/](https://sample.conao3.com/leandantic/) のブラウザデモはJavaScriptで書き直したモックではありません。
私が作った [leanfran](/blog/2026/23d62c) 0.20.0のCバックエンドとEmscripten 6.0.9を使い、Leandantic v0.1.0本体のLeanモデルを約318KiBのWasmへコンパイルしています。

このWasmはWeb Workerでローカル実行しています。
ネイティブLeanとWasmの出力が72ケースで一致することも確認済みです。

モデル定義や詳しい使用例は [GitHubリポジトリ](https://github.com/conao3/lean-leandantic) に置いています。
興味があればブラウザデモとあわせて覗いてみてください。

