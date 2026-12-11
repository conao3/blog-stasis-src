Title: Lean 4で証明した関数をTypeScriptから呼ぶ最小手順と使いどころ
Date: 2026-12-10 19:18
Updated: 2026-12-10 19:18
Draft: true
Tags: lean typescript formal-verification code-generation lean-leanfran tutorial


Lean 4で書いて証明した関数やデータ型をTypeScriptから使うには、TypeScriptファイル内へブロックを埋め込む方法、通常の `lake` プロジェクトからモジュールを生成する方法、既存のTypeScript関数をLeanモデルへ翻訳して検証する方法の3つがあります。
コードの規模と既存のTypeScript実装があるかどうかで使い分けると、実行環境やCIにLeanを入れないままNode.js、Bun、ブラウザで動かせます。

この記事ではLean 4.35.0とNode.js 22.18以降を対象に、自作のコード生成器 [leanfran](https://github.com/conao3/lean-leanfran) のv0.17.0を例として3つの経路の選び方と最小手順、証明が保証する範囲と制約をまとめます。
Lean 4の文法と証明の基礎は [devaのLeanガイド](https://deva.conao3.com/lean/) に、多言語対応の全体像は [leanfranの紹介記事](/blog/2026/23d62c) に、Rust向けの比較と手順は [Lean 4とRustを組み合わせる記事](/blog/2026/339dac) にまとめています。

<div class="github-card" data-repo="conao3/lean-leanfran"><a href="https://github.com/conao3/lean-leanfran"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-leanfran</strong></span></span><span class="github-card-description">Embed Lean 4 proofs in Rust, Python, TypeScript, Go, C, Clojure &amp; PHP. Turn boundary schemas into proof assumptions and verify host functions.</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# 3つの経路と使い分け

Lean 4とTypeScriptをつなぐとき、LeanのCランタイムをWebAssemblyやネイティブアドオン経由で読み込む構成では配布サイズが大きくなり実行環境ごとの設定も増えます。
`leanfran` はLeanコンパイラの中間表現である `Lean.IR` から型付きTypeScriptモジュールとStandard Schema準拠のバリデータを直接出力するため、生成したコードはNode.js、Bun、ブラウザ上で通常のnpmパッケージだけで動かせます。

![img](../../../../resources/public/img/df6a1e-ts-workflows.svg)

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">経路</th>
<th scope="col" class="org-left">実装を書く言語</th>
<th scope="col" class="org-left">実行時にLeanが必要か</th>
<th scope="col" class="org-left">主な仕組み</th>
<th scope="col" class="org-left">向いている場面</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">1. <code>lean(...)</code> で埋め込む</td>
<td class="org-left">Lean 4</td>
<td class="org-left">不要</td>
<td class="org-left"><code>sync</code> による生成、Zodモデル取り込み、Standard Schema</td>
<td class="org-left">APIの割引計算や状態遷移など小規模なロジックと境界バリデーション</td>
</tr>

<tr>
<td class="org-left">2. <code>lake</code> プロジェクトから生成</td>
<td class="org-left">Lean 4</td>
<td class="org-left">不要</td>
<td class="org-left"><code>leanfran generate</code> によるモジュール一括変換</td>
<td class="org-left">ソルバーやパーサなど複数ファイルに分ける中規模以上の純粋ロジック</td>
</tr>

<tr>
<td class="org-left">3. <code>model(...)</code> でTS関数を検証</td>
<td class="org-left">TypeScript</td>
<td class="org-left">検証と抽出時のみ必要</td>
<td class="org-left"><code>check</code> による翻訳と証明検査、 <code>checkModel</code> 、 <code>csimp</code> 置換</td>
<td class="org-left">既存のTypeScript関数を書き換えずに性質を証明したいとき</td>
</tr>
</tbody>
</table>

生成した `_lean/` ディレクトリ、 `leanfran.manifest.json` 、 `leanfran.lock` をリポジトリへcommitしておけば、アプリケーションの実行や通常のテストにLeanは不要です。
CIでも `leanfran --lang typescript status` を呼ぶだけで、Leanを起動せずに生成物や証明が最新のソースと一致しているかを確認できます。


# Leanで書いてTypeScriptから呼ぶ最小手順

まずnpmパッケージの `leanfran` を追加します。

```sh
pnpm add leanfran
```

このパッケージにはCLIラッパーが入っており、LinuxとmacOSでは初回実行時にビルド済みコンパイラを自動でダウンロードします。
動的リンクされたバイナリが動かないNixOSなどの環境では、Nixからコンパイラを入れます。

```sh
nix profile install 'github:conao3/lean-leanfran/v0.17.0#leanfran'
```

生成や検証を行う開発環境にはLean 4.35.0の `lean` と `lake` が必要です。


## 小規模ロジックと境界バリデーションはleanブロックで埋め込む

価格計算や権限判定のような小規模なロジックは、TypeScriptファイル内に `lean(...)` ブロックとして型定義、関数、定理を並べて書けます。
以下は [pricing-apiサンプル](https://github.com/conao3/lean-leanfran/tree/v0.17.0/langs/TypeScript/samples/pricing-api) の抜粋で、Zodで定義した `LineItem` を `models` オプションでLeanの構造体として取り込み、割引後の金額が小計を超えない定理 `total_le` を検査しています。

```ts
// src/pricing.ts
import { lean, type LeanBlock } from "leanfran"
import * as z from "zod"
import * as pricing from "./_lean/pricing.ts"

export const LineItem = z.object({
  sku: z.string().min(1),
  qty: z.number().int().min(1),
  unitPrice: z.number().int().min(0),
})

export const block: LeanBlock = lean(
  "pricing",
  String.raw`
inductive Discount where
  | none
  | percent (p : Nat) (h : p ≤ 100)
  | fixed (amount : Nat)

structure Order where
  items : List LineItem
  discount : Discount

def subtotal (items : List LineItem) : Nat :=
  items.foldl (fun acc i => acc + i.qty * i.unitPrice) 0

def total (o : Order) : Nat :=
  match o.discount with
  | .none => subtotal o.items
  | .percent p _ => subtotal o.items - subtotal o.items * p / 100
  | .fixed a => subtotal o.items - a

theorem total_le (o : Order) : total o ≤ subtotal o.items := by
  unfold total; split <;> omega
`,
  { models: { LineItem } },
)
```

この状態で `pnpm exec leanfran --lang typescript sync` を実行すると、Lakeが `total_le` の証明を検査したうえで同じディレクトリの下に `_lean/pricing.ts` を生成します。
生成された `pricing.Order` は [Standard Schema](https://standardschema.dev/) 準拠のスキーマを兼ねており、Zodのスキーマと同じようにHonoの `sValidator` へ渡せるほか、OpenAPI 3.0のJSON Schemaも出力できます。

```ts
// src/api.ts (抜粋)
export const app: Hono = new Hono()
  .post("/total", sValidator("json", pricing.Order), (c) =>
    c.json({ total: Number(pricing.total(c.req.valid("json"))) }),
  )
```

Leanの帰納型 `Discount` に書いた証明フィールド `h : p ≤ 100` は実行時に条件を判定する関数へコンパイルされるため、150%割引のような不正リクエストはAPI境界でHTTP 400になり、OpenAPIスキーマにも `"maximum": 100` が入ります。
`node samples/pricing-api/src/main.ts` を実行すると、Lean側の証明フィールド違反とZod側の制約違反がどちらも400で返ります。

```text
"none" 200 560
{"percent":{"p":25}} 200 420
{"fixed":{"amount":1000}} 200 0
{"percent":{"p":150}} 400 Discount.percent.h: p ≤ 100
qty 0 400 Too small: expected number to be >=1
```

Zodで指定した `qty` の下限や `sku` の最小文字数のような境界制約もLean構造体の証明フィールドに変換されるため、Lean側の定理証明で前提として使えます。


## 中規模以上はlakeプロジェクトから生成する

定義や補題が増えるとエディタのInfoviewやモジュール分割が必要になるため、通常の `lake` プロジェクトとしてLeanを書き、 `leanfran generate` でTypeScriptへ一括変換します。
たとえば [roman-numeralsサンプル](https://github.com/conao3/lean-leanfran/tree/v0.17.0/langs/TypeScript/samples/roman-numerals) のように、ルート直下の `leanfran.toml` へ対象ディレクトリとモジュールを記述すると指定した出力先へTypeScriptファイルが生成されます。

```toml
[[generate]]
lang = "typescript"
lake-dir = "lean"
output-dir = "src/_lean"
modules = ["Roman"]
```

実アプリの例では9×9ロジックパズル「ぺこらを探せ」の推論規則と唯一解の証明を `lake` プロジェクトで書き、 `leanfran generate` でブラウザ向けTypeScriptへ変換してWeb Worker上で動かしています。
詳しくは [ぺこらを探せの開発記事](/blog/2026/2ce74f) にまとめています。


# 既存のTypeScript関数をLeanで検証する

実装を通常のTypeScriptのまま保ちたいときは、仕様だけを `lean(...)` ブロックに書いて対象のTypeScript関数を `model(...)` で登録します。
以下は [verified-typescriptサンプル](https://github.com/conao3/lean-leanfran/tree/v0.17.0/langs/TypeScript/samples/verified-typescript) の抜粋で、再帰で書いた仕様の `sums.sumTo` と、TypeScriptの `for` ループで書いた `sumTo` を `refines` で結び付けています。

```ts
// src/sum.ts
import { lean, type LeanBlock } from "leanfran"
import type { Nat } from "leanfran/schema"
import { model } from "leanfran/verify"
import * as sums from "./_lean/sum.ts"

export const block: LeanBlock = lean(
  "sums",
  String.raw`
def sumTo : Nat → Nat
  | 0 => 0
  | n + 1 => sumTo n + (n + 1)

theorem two_mul_sumTo (n : Nat) : 2 * sumTo n = n * (n + 1) := by
  induction n with
  | zero => rfl
  | succ n ih =>
    simp only [sumTo, Nat.mul_add, ih, Nat.add_mul, Nat.mul_one, Nat.one_mul]
    omega
`,
)

export function sumTo(n: Nat): Nat {
  let total = 0n
  for (let i = 0n; i <= n; i++) total += i
  return total
}

model(sumTo, { refines: sums.sumTo })
```

`pnpm exec leanfran --lang typescript check --require proved` を実行すると、TypeScript関数をLeanのモデルへ翻訳して `lean/Proofs/` にある証明を検査し、結果を `leanfran.lock` へ書き込みます。
検証済みサンプルで `status --require proved` を実行すると、次のように表示されます。

```text
src/sort.ts:insertSorted [length]: proved
src/sort.ts:insertSorted [sorted]: proved
src/sum.ts:sumTo [refines]: proved
src/sum.ts:sumTo [returns_nat]: proved
```

`refines` の証明が前提条件なしで通ると、生成された `sums.sumTo` はLeanの再帰実装ではなく証明済みのTypeScript関数 `sumTo` を直接呼ぶようになります。
大きな入力 `sums.sumTo(1_000_000)` でも `500000500000` を返せます。

証明を書く前の段階でも `checkModel` を呼べば `fast-check` によるランダムテストが既定200件で動き、実装と仕様の食い違いを反例付きで見つけられます。
手元のNode.js 24環境ではLeanを起動せずに `pricing-api` 、 `roman-numerals` 、 `verified-typescript` の3サンプルすべてを実行して0.5秒で完了しました。


# 証明が保証する範囲と制約

Lean 4とTypeScriptを組み合わせるときは、Leanカーネルが保証する範囲と証明の外側で信頼する要素を分けて把握しておく必要があります。
カーネルが保証するのは「Leanの定義に対して定理の証明が成り立つこと」までであり、定義が業務要件に合っているか、また `leanfran` のIR変換やランタイム、TypeScriptからLeanへの翻訳器がJavaScriptの意味論と一致するかは証明の対象外です。

変換結果の食い違いを検出するため、 `leanfran` のCIでは生成したTypeScriptコードとLeanのCバックエンドの出力を比べる差分テストとファズテストを実行しています。
定理の条件が弱すぎないかを調べたい場合は、変異テストツールを扱う [LeanでのMutation Testの記事](/blog/2026/51d6b7) の手法も組み合わせられます。

`leanfran` v0.17.0には次の制約があります。

-   Leanの `Nat` と `Int` はTypeScriptの `bigint` へ対応し、引数には安全な整数範囲の `number` も渡せます。
    ただし `model(...)` の検証で `number` 演算を扱う場合は2の53乗未満の安全な整数に収まる前提が付くため、任意精度の加算には `bigint` を使います。
-   `Task` などの並行処理、OSのファイルメタデータ取得、 `IO.getRandomBytes` 、生のTTY操作はネイティブ実装と同じ結果を再現できないため、生成時に終了コード254で停止します。
-   `model(...)` で翻訳できるのは決定論的な型付きサブセットに限られ、オブジェクトや配列の参照比較や `while` ループの展開を伴う証明は対象外です。
-   Bunでは `String.raw` 内の非ASCII文字がエスケープ文字列へ変換されてハッシュがずれるため、 `≤` や `→` を含むブロックをBunで動かすときは通常のテンプレートリテラルで書きます。


# おわりに

TypeScriptプロジェクトへLean 4を導入するときは、すべてを書き直そうとせず金額計算や状態遷移のように境界が明確な純粋ロジックから `lean(...)` で切り出すと組み込みやすくなります。
モジュールが増えてきたら `leanfran generate` へ移し、既存のTypeScript実装を残したまま仕様どおりに動くか確かめたい箇所は `model(...)` と `checkModel` から始めて重要な関数だけLeanで証明します。

型対応や状態機械オラクル、14段階のステップ別サンプルは [leanfranのTypeScriptガイド](https://github.com/conao3/lean-leanfran/blob/v0.17.0/docs/typescript-guide.md) と [サンプル集](https://github.com/conao3/lean-leanfran/tree/v0.17.0/langs/TypeScript/samples) を参照してください。

