Title: 検証に通ったJSONの制約をそのまま証明として使えるLean 4のPydantic風ライブラリLeandanticを作った
Date: 2026-12-20 09:17
Updated: 2026-12-20 09:17
Draft: true
Tags: lean formal-verification pydantic json json-schema validation release lean-leandantic webassembly lean-leanfran lean-leanassay clojure-clantic testing mutation-testing


Lean 4で外部のJSONをバリデーションするとき、標準の `deriving FromJson` では不備が1件ずつしか分からず、既定値つきのフィールドを省いた入力も拒否されます。
通過した値も素の `Nat` や `String` のままなので後続の関数で再検査が必要ですが、Pydantic風の [Leandantic](https://github.com/conao3/lean-leandantic) は制約の証明を型に残せます。

Pydanticと自作のClojureライブラリ [clantic](/blog/2026/dfce8d) に倣い、1つの `model` 宣言から、構造体、すべてのエラーをまとめて返すバリデータ、エンコーダ、Draft 2020-12のJSON Schemaを生成します。
本体は外部パッケージに依存せずLean 4標準ライブラリだけで動きます。

ライセンスはApache-2.0で、この記事は `v0.1.0` とLean 4.35.0での実測にもとづきます。
同じLeanモデルをWasmへコンパイルした [ブラウザデモ](https://sample.conao3.com/leandantic/) も公開しているので、インストールなしで検証結果や厳格モードの挙動を試せます。

<div class="github-card" data-repo="conao3/lean-leandantic"><a href="https://github.com/conao3/lean-leandantic"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-leandantic</strong></span></span><span class="github-card-description">Pydantic-style validation, structured errors and JSON Schema in Lean 4</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/f2f2df-demo.png)


# deriving FromJsonと何が違うのか

まず `PlainUser` と `model User` を並べます。

```lean
import Leandantic
open Lean (FromJson)
open Leandantic
open scoped Leandantic.Syntax

structure PlainUser where
  name : String
  age : Nat
  admin : Bool := false
  deriving FromJson

model User (derive := true) where
  name : String (minLength := 1)
  age : Nat (ge := 18) (le := 120)
  admin : Bool := false

#eval User.validateJson r#"{"name":"Ada","age":"36"}"#
-- Except.ok { name := "Ada", age := 36, admin := false }

example (u : User) : 18 ≤ u.age.val ∧ u.age.val ≤ 120 := u.age.property
```

`PlainUser` には18以上という条件を書く場所がなく、 `name` と `admin` の不備も最初の1件しか返りません。
一方、 `User` では文字列の `"36"` が数値の `36` へ変換され、省略された `admin` にも既定値の `admin := false` が補われます。

同じ入力を両方へ渡して比べます。
重複キーの扱いと大きな指数の展開は `Lean.Json.parse` 側の挙動で、Leandanticはパース前の走査や設定で制御できます。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">入力</th>
<th scope="col" class="org-left"><code>deriving FromJson</code> と <code>Lean.Json.parse</code></th>
<th scope="col" class="org-left">Leandantic</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><code>{"name":42,"age":17,"admin":"maybe"}</code></td>
<td class="org-left"><code>PlainUser.name: String expected</code> の1件のみ</td>
<td class="org-left">3件同時報告。 <code>string_type</code> と <code>greater_than_equal</code> と <code>bool_parsing</code></td>
</tr>

<tr>
<td class="org-left"><code>{"name":"Ada","age":36}</code></td>
<td class="org-left"><code>PlainUser.admin: Bool expected</code> で失敗</td>
<td class="org-left"><code>ok { name := "Ada", age := 36, admin := false }</code></td>
</tr>

<tr>
<td class="org-left"><code>{"name":"Ada","age":18,"age":20,"admin":true}</code></td>
<td class="org-left">後勝ちで受理し <code>age := 20</code></td>
<td class="org-left">既定は後勝ちで <code>rejectDuplicateKeys := true</code> で <code>json_duplicate_key</code></td>
</tr>

<tr>
<td class="org-left"><code>{"name":"Ada","age":1e999999999}</code></td>
<td class="org-left"><code>Lean.Json.parse</code> が10の累乗を展開。計測は後述</td>
<td class="org-left">パース前の走査で <code>json_exponent_too_large</code> を即返す</td>
</tr>
</tbody>
</table>

異常な入力 `{"name":42,"age":17,"admin":"maybe"}` を渡して `toString` で表示すると、3か所の不備が一度に返ります。
この異常入力は冒頭のブラウザデモの入力欄へ貼り付けた画面と同じ値です。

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

フィールドに書いた `Nat (ge := 18) (le := 120)` や `String (minLength := 1)` は部分型 `Subtype` として生成されます。
Leanの部分型 `Subtype` は、値 `.val` とその値が条件を満たす証明 `.property` の組です。

そのため `u : User` を受け取れば、 `u.age.property` がそのまま `18 ≤ u.age.val ∧ u.age.val ≤ 120` の証明になります。
なお `as "name"` の重複エイリアスや範囲外のリテラル既定値はコンパイル時にエラーになります。

TypeScriptのbrand型やScalaのrefined型にも検証済みのタグを型に載せる発想はありますが、Leandanticのフィールドには命題の証明項そのものが残ります。
整数の線形な不等式を自動で解くタクティクの `omega` などへそのまま渡せるので、実行時に範囲を調べ直す必要がありません。

複数フィールドにまたがる条件は `where` 節で書けます。
次の `Stay` モデルでは `as "check_out"` でJSON側のキー名を変え、 `where "invalid_range" at departure` で前後関係を宣言しています。

`Stay.validateJsonChecked` が返す `Stay.Checked` は、 `Stay` の値と `arrival < departure` の証明を組にした部分型です。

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

`nights` は `s.property` から `s.val.arrival < s.val.departure` を取り出して `omega` を通すため、宿泊数が1以上である条件を再検査せずに保証できます。

`{"arrival":4,"check_out":3}` のエラーです。
返ったエラー `e` に対して `e.errors.map ErrorDetail.pointer` を呼ぶと、RFC 6901のJSON Pointerとして `#["/check_out"]` が返ります。

```text
1 validation error for Stay
check_out
  Departure must be after arrival [code=invalid_range]
```

ただし `Stay` 型自体は `def badStay : Stay := { arrival := 4, departure := 3 }` のように手で作れるので、 `where` の証明は `Stay.Checked` 経由でのみ得られます。
また `where` つきモデルを別のモデルのフィールドやリストへ入れ子にした場合、実行時に検査は走りますが外側のモデルには `Checked` 型が生成されません。


# Pydanticや既存のLean 4ライブラリとの違い

Leandanticはエラー形式や未知キーの方針をPydanticに揃えつつ、真偽値の変換規則や対応する型はLeanに合わせて絞っています。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">観点</th>
<th scope="col" class="org-left">内容</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Pydanticと揃えた点</td>
<td class="org-left">緩い変換と <code>strict := true</code> の厳格モード切替、エラーの種類名と英語メッセージ、既定値補完、 <code>extra := .ignore</code> と <code>extra := .forbid</code> の未知キー方針、JSON Schema、 <code>TypeAdapter</code></td>
</tr>

<tr>
<td class="org-left">Pydanticと違う点</td>
<td class="org-left">エラーのキー名はPydanticの <code>type</code> ではなく <code>code</code> で、 <code>extra</code> にも <code>allow</code> はない。 <code>Codec.bool</code> の緩い変換は <code>"true"</code> と <code>"false"</code> のみで <code>"yes"</code> や <code>"on"</code> や <code>"True"</code> は拒否。 <code>Float</code> と直和型 <code>inductive</code> は未対応で範囲略記は <code>Nat</code> と <code>String</code> のみ。検証後の値が制約の証明を型に保持</td>
</tr>
</tbody>
</table>

`Stay.jsonSchemaString` の出力です。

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
また `strict := true` の厳格モードにおける整数解釈はパース後の `Lean.JsonNumber` で指数が0であることを要求するため、 `1e2` や `2.4e1` は受理する一方、 `24.0` や `240e-1` は拒否します。

先行するLean 4ライブラリには [predictable-machines/lean4-json-schema](https://github.com/predictable-machines/lean4-json-schema) の `v0.2.4` があります。

`deriving HasJSONSchema` で構造体や帰納型からJSON Schemaを導出し、同名の `validateJson` がスキーマに対する合否だけを返します。
あわせて、標準の `toJson` の出力が導出したスキーマに適合することを証明します。

型つきの値へ復号しながらすべてのエラーを蓄積し、検証後の値に部分型で証明を持たせるLeandanticとは向きが異なります。


# 信頼できない入力への備え

外部から届くJSONをそのまま `Lean.Json.parse` へ渡すと、極端に大きな指数を持つ数値で10の累乗を展開します。
手元の1回の計測では、 `1e999999999` を渡すと約14.8秒と最大メモリ約3.1GiBを消費しました。

Leandanticはパース前に `JsonLimits` で入力文字列を走査し、既定でサイズ8MiB、ネスト深さ128、仮数4,096桁、指数絶対値400を上限にしています。
上限を変えたいときは `JsonLimits` を指定して `T.validateJsonWith` を呼びます。

オブジェクトの重複キーは既定で後勝ちですが、 `T.validateJsonWithOptions { rejectDuplicateKeys := true }` を呼ぶと `json_duplicate_key` で拒否できます。
また既定のエラー出力には問題となった入力値を含めないため、デバッグで入力値まで表示したいときは `render (withInput := true)` を明示して呼び出します。


# どこまで証明でどこからテストか

Leanでは `partial` を付けた関数は停止性の証明を省ける代わりに、定理の中で中身を展開できません。
標準の `Lean.Json.parse` や重複キー拒否用の自前パーサ、自前レンダラの `JsonOutput.render` はこの `partial` なので、一般のJSON文字列を読み戻す定理を直接は書けません。

そこでLeandanticは、証明で扱える範囲を `Lean.Json` の値どうしの往復と、空白や `\uXXXX` エスケープを持たない専用文法での文字列往復に分けています。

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

専用文法の往復は定理で示せます。
エンコーダ `Model.dumpVerified?` が出力した文字列は、専用パーサ `VerifiedJson.validateVerified` で元の値へ戻ります。

```lean
example (u : User) {s : String} (h : Model.dumpVerified? u = some s) :
    VerifiedJson.validateVerified s = .ok u :=
  Model.validateVerified_dumpVerified u h
```

`Model.dumpVerified?` は出力の前に、専用文法の値から作り直した `Lean.Json` が元の値と一致するかを実行時に調べ、一致しなければ `none` を返します。
`Json` の `BEq` では等式の証明にならないので、オブジェクトを保持する平衡木の形とサイズのキャッシュまで比べています。

戻り値が `Option String` なのはこのためで、 `some` を必ず返すという定理はありません。
`U+0020` 未満の制御文字のうち `\n` と `\r` と `\t` 以外、たとえば `U+0001` を含む文字列では `none` を返します。

冒頭の `"Ada"` と `36` の `User` を `u` とすると、 `u.dumpJson` は辞書順の `{"admin":false,"age":36,"name":"Ada"}` を出しますが、 `Model.dumpVerified? u` は `some "{\"age\":36,\"admin\":false,\"name\":\"Ada\"}"` となりキー順が異なります。
仮数-120で小数点以下2桁の `Lean.JsonNumber` も、 `dumpJson` では `-1.20` になる一方、 `dumpVerified?` では `some "-120e-2"` という形式になります。

専用パーサは空白が1つ入るだけで失敗し入力制限や重複キー拒否も通らないため、信頼できない外部入力には通常の `validateJson` を使います。

なお、 `24.0` や `2400e-2` を `24` と読む `decimalNat?` には必要十分条件 `decimalNat?_iff` を証明しています。
定理が実装の変更を検出できるかを調べる変異テストツールの [leanassay](/blog/2026/586347) で、23件の変異がすべて検出されることも確認済みです。


# 導入手順とブラウザデモの仕組み

Lean 4.35.0のプロジェクトへ導入するには、 `lakefile.toml` に次を追加して `lake update` を実行し、続けて `lake build` でビルドします。

```toml
[[require]]
name = "leandantic"
git = "https://github.com/conao3/lean-leandantic"
rev = "v0.1.0"
```

冒頭で紹介した [sample.conao3.com/leandantic/](https://sample.conao3.com/leandantic/) のブラウザデモはJavaScriptで書き直したモックではなく、Leandantic v0.1.0本体のLeanモデルを、Leanの関数を他言語から呼べる形に生成する自作ツール [leanfran](/blog/2026/23d62c) 0.20.0のCバックエンドとEmscripten 6.0.9で約318KiBのWasmへコンパイルしたものです。
このWasmをWeb Workerでローカル実行しており、ネイティブLeanとWasmの出力が72ケースで一致することも確認済みです。

現時点で `Float` と `inductive` の直和型、入れ子モデルの `Checked` 生成には対応していません。
モデル定義とコードの詳細は [GitHubリポジトリ](https://github.com/conao3/lean-leandantic) に置いているので、興味があれば覗いてみてください。

