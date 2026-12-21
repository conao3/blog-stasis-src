Title: 検証に通ったJSONの制約をそのまま証明として使えるLean 4のPydantic風ライブラリleandanticを作った
Date: 2026-12-20 09:17
Updated: 2026-12-20 09:17
Draft: true
Tags: lean formal-verification pydantic json json-schema validation release lean-leandantic webassembly lean-leanfran lean-leanassay clojure-clantic testing mutation-testing


Lean 4向けのPydantic風JSON検証ライブラリleandanticを作りました。
以前Clojureで [clantic](/blog/2026/dfce8d) を作った流れで、モデル定義と一括エラーとJSON SchemaをLean 4でもまとめて扱えたら便利だなと思いました。

検証に通った条件をそのまま証明として持ち歩けるのもLean 4で作る面白さです。
たとえば宿泊日数を計算するときに、チェックアウトが後かどうかをもう一度調べずに済みます。

標準の `deriving FromJson` は手軽ですが、実務寄りのJSONを受けると少し物足りないところがあります。
エラーが最初の1件で止まってしまいますし、 `admin` に既定値を書いていても省略すると `Bool expected` で失敗します。

`deriving FromJson` だけでは年齢の上下限や文字数までは指定できません。
RustのSerdeのようにシリアライズ中心で組むのではなく、PythonのPydanticのようにモデル宣言から検証とエラー整形とJSON Schemaまで一気に揃う作りにしています。

手元で試しやすいように [ブラウザデモ](https://sample.conao3.com/leandantic/) も用意しました。
これはJavaScriptのモックではなく、自作の [leanfran](/blog/2026/23d62c) 0.20.0のCバックエンドとEmscripten 6.0.9でLeanモデル本体を約318 KiBのWasmへ変換し、Web Worker上で動かしています。

ネイティブのLeanと72ケースで同じ結果になることも確認済みです。

<div class="github-card" data-repo="conao3/lean-leandantic"><a href="https://github.com/conao3/lean-leandantic"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-leandantic</strong></span></span><span class="github-card-description">Pydantic-style validation, structured errors and JSON Schema in Lean 4</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/f2f2df-demo.png)


# 導入

対象はLean 4.35.0で、ライセンスはApache-2.0です。
外部パッケージへの依存はないので、 `lakefile.toml` へ以下を足してから `lake update` を実行するだけで使い始められます。

```toml
[[require]]
name = "leandantic"
git = "https://github.com/conao3/lean-leandantic"
rev = "v0.1.0"
```


# モデルを書いて一括で検証する

`model` マクロでフィールドの型や制約を書くと、検証関数が自動で生成されます。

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

既定の緩いモードでは文字列の `"36"` を数値の `36` へ変換してくれます。
省略された `admin` にも既定値の `false` が入ります。

冒頭のデモで `Three errors` を選ぶと渡される `{"name":"","age":17,"admin":"yes"}` では、3か所の不備が位置とエラーコード付きでまとめて返ります。

```text
3 validation errors for User
name
  String should have at least 1 character [code=string_too_short]
age
  Input should be greater than or equal to 18 [code=greater_than_equal]
admin
  Input should be a valid boolean, unable to interpret input [code=bool_parsing]
```

フォームやAPIの入力チェックでは1件ずつ直しては送り直すのが手間なので、こうして全部まとめて返ってくると助かりますね。


# 制約の証明をそのまま後続の処理で使う

leandanticで一番面白いのが、制約の持ち方だと思います。
下限や上限を付けたフィールドはLeanの `Subtype` になり、値 `.val` と条件の証明 `.property` を組で持ちます。
この証明は後続の関数で `omega` などのタクティクへそのまま渡せます。

複数フィールドにまたがる条件も `where` 節で書けます。
JSONキーの別名は `as "check_out"` のように添えられます。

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

`Stay.validateJsonChecked` を通すと、値と `arrival < departure` の証明を抱えた `Stay.Checked` が返ります。
おかげで `nights` の中ではもう一度チェックを書かずに、宿泊数が正であることを証明できます。

違反する入力 `{"arrival":4,"check_out":3}` を渡したときの出力は次のようになります。
エラーの位置も別名の `/check_out` で返ります。

```text
1 validation error for Stay
check_out
  Departure must be after arrival [code=invalid_range]
```

ちなみに別名の重複や、年齢の範囲を外れた数値リテラルの既定値はコンパイル時にエラーになります。
書き間違いを実行前に弾いてくれるのは心強いですね。


# JSON Schemaと実運用向けのガード

定義したモデルからはDraft 2020-12のJSON Schemaも出力できます。
先ほどの `Stay` に対して `Stay.jsonSchemaString` を呼ぶと、次のJSONが得られます。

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

`where` 節で書いた複数フィールド間の条件まではJSON Schemaに表せませんが、型の形や必須項目はそのまま出ます。

ほかにも `strict := true` で暗黙の型変換を止めたり、 `extra := .forbid` で未定義キーを弾いたりできます。

外部入力を受けるならパース前の防御も気になるところです。
標準の `Lean.Json.parse` に `1e999999999` のような大きな指数を渡すと10の累乗を展開してしまい、手元で1回測ると約14.8秒と最大メモリ約3.1 GiBを消費しました。

leandanticでは既定で指数の絶対値が400を超えるとパース前に弾きます。
その他の入力上限や重複キーの拒否、対応型の一覧などは [README](https://github.com/conao3/lean-leandantic#readme) にまとめています。


# 証明できるところと外側の仕組み

標準パーサの内部には `partial` な処理があるため、そのままでは一般の文字列往復まで定理に展開しきれません。

そこでleandanticでは証明を2つに分けています。
1つは `Lean.Json` の値レベルでの往復、もう1つはパースの仮定を外してそのまま往復定理を書ける専用の文字列文法です。

![img](../../../../resources/public/img/f2f2df-guarantee-flow.svg)

専用文法である `Model.dumpVerified?` と `VerifiedJson.validateVerified` の往復は、次のように定理として使えます。

```lean
example (u : User) {s : String} (h : Model.dumpVerified? u = some s) :
    VerifiedJson.validateVerified s = .ok u :=
  Model.validateVerified_dumpVerified u h
```

専用文法は空白を許さないため、外部から届く通常のJSONには `validateJson` を使います。
`36.0` のようなJSON数を自然数に変換する `decimalNat?` については、自作の変異テストツール [leanassay](/blog/2026/586347) で入れた23件の変異を2つの性質ですべて検出できました。

なおLean 4の先行ライブラリとして [predictable-machines/lean4-json-schema](https://github.com/predictable-machines/lean4-json-schema) の `v0.2.4` があります。
あちらはスキーマ導出と合否チェックが中心で、デコードやエラー蓄積や `Subtype` への証明保持を狙うleandanticとは用途が異なります。


# おわりに

検証を通った瞬間に制約の証明まで手元に残るのは、Lean 4ならではの気持ちよさでやっぱり良いですね。
以前作ったclanticと並べてみると、言語ごとの強みの違いも見えて面白かったです。

まずは [ブラウザデモ](https://sample.conao3.com/leandantic/) でエラー蓄積の動きを触ってみてください。
気になったら [conao3/lean-leandantic](https://github.com/conao3/lean-leandantic) もぜひ覗いてみてください。

