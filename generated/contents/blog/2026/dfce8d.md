Title: MalliスキーマでClojureの実行時検証と静的型検査をつなぐclanticとcljsoundを作った
Date: 2026-12-08 23:00
Updated: 2026-12-29 12:57
Tags: clojure malli pydantic lean rust lsp formal-verification release clojure-clantic rust-cljsound lean-leanfran
Summary: Malliスキーマを軸にClojureの実行時変換と検証を1呼び出しで済ませるclanticと、JVMなしで契約を静的に検査するcljsoundの設計と使い方を紹介します。


ClojureでWebアプリやCLIを書いていると、外部入力を変換する決まりきった記述と関数内部で起きるNullPointerExceptionの両方が負担になります。
そこでMalliスキーマを共通の契約にして実行時と静的検査をつなぐ2つのOSSを作り、 [Clojars](https://clojars.org/io.github.conao3/clantic) と [GitHub Releases](https://github.com/conao3/rust-cljsound/releases/tag/v0.2.0) に公開しました。

実行時境界を受け持つのがClojureライブラリの [clantic](https://github.com/conao3/clojure-clantic) で、静的型検査を受け持つのがRust製バイナリの [cljsound](https://github.com/conao3/rust-cljsound) です。
いずれもApache-2.0ライセンスで公開しており、clanticはClojure 1.12とMalli 0.20系で動作し、cljsoundはJVMなしで単体動作します。

<div class="github-card" data-repo="conao3/clojure-clantic"><a href="https://github.com/conao3/clojure-clantic"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>clojure-clantic</strong></span></span><span class="github-card-description">Validate, coerce, and clean Clojure maps in one call</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #db5855"></span>Clojure</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

<div class="github-card" data-repo="conao3/rust-cljsound"><a href="https://github.com/conao3/rust-cljsound"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>rust-cljsound</strong></span></span><span class="github-card-description">A clojure.core type checker with soundness proofs in Lean 4 and a Rust language server for diagnostics and hover.</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #dea584"></span>Rust</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/dfce8d-malli-architecture.svg)


# 実行時境界と静的検査の2つの課題

HTTPリクエストやJSONをClojureで受け取るとき、型変換とデフォルト値補完に加えて余剰キー除去やエラー整形もまとめて行いたくなります。
素のMalliでは `string-transformer` や `strip-extra-keys-transformer` と `java.time` 用のデコーダを毎回組み立てる必要があります。

コードベース内部ではclj-kondoが構文や引数の個数を検査してくれるものの、閉じたマップのキー名の打ち間違いや `:or` デフォルトに `nil` が渡る不具合までは止められません。
動的型付けの柔軟さを保ちつつ境界の記述を短くして内部の型バグを事前に見つける仕組みが欲しくなりました。


# 1呼び出しで変換と検証を済ませるclantic

clanticはClojureとPydanticを組み合わせた名前で、素のClojureマップをスキーマとしてそのまま書けます。
`deps.edn` に1行追加すれば導入できます。

```clojure
{:deps {io.github.conao3/clantic {:mvn/version "0.2.0"}}}
```

バージョン0.2.0ではプリミティブ型の自動変換と `java.time` 型に加え、数値や文字列の範囲制約と正規表現に対応しています。
複数フィールドを横断するカスタムバリデータも書けます。

たとえば入力文字列を数値と日付へ変換しつつデフォルト補完と余剰キー除去と大小比較を1回の `c/validate` で実行できます。

```clojure
(require '[conao3.clantic :as c])

(def UserRange
  [:validate
   {:name [:string {:min 1 :max 100}]
    :min [:int {:min 0}]
    :max [:default :int 10]
    :joined-on :local-date}
   #(<= (:min %) (:max %))
   "min must be <= max"])

(c/validate UserRange
  {:name "Alice"
   :min "5"
   :joined-on "2026-01-15"
   :extra "ignored"})
;;=> {:name "Alice"
;;    :min 5
;;    :max 10
;;    :joined-on #object[java.time.LocalDate "2026-01-15"]}
```

この例では `:min` の文字列が整数へ変換されて欠けていた `:max` に10が補完され、スキーマにない `:extra` が除かれたうえで横断チェックが走ります。
フィールドに型エラーがあれば横断チェックは走りません。


## Malliの既存資産と切れない設計

独自DSLだけで閉じると既存のMalli関連ライブラリと分断されてしまうため、clanticのスキーマは `c/->malli` で標準のMalliベクタへ戻せるようにしました。

```clojure
(c/->malli {:user {:name :string}} {:closed true})
;;=> [:map {:closed true}
;;    [:user [:map {:closed true}
;;            [:name :string]]]]
```

変換したスキーマは `malli.json-schema` や `malli.generator` やReititへそのまま渡せます。
`malli.experimental.lite` でも短く書けますが、transformerの組み合わせや `java.time` 変換を省いて1呼び出しで完結させたい場面ではclanticのほうが手順が少なくなります。


# JVMなしでMalli契約を静的に検査するcljsound

cljsoundはClojureとsoundnessを組み合わせた静的型チェッカー兼LSPサーバーです。
型検査のコアをLean 4で実装して健全性を証明し、自作コンパイラの [leanfran](/blog/2026/23d62c) でネイティブRustへ変換しています。

たとえば次の2つの関数はclj-kondoで警告が0件ですが、実行するとどちらもNullPointerExceptionを投げます。

```clojure
(ns app.core)

(defn position->row-col
  {:malli/schema [:=> [:cat [:map {:closed true} [:line :int] [:character :int]]] [:vector :int]]}
  [{:keys [lin character]}]
  [(inc lin) (inc character)])

(defn next-port []
  (let [{:keys [port] :or {port 8080}} {:port nil}]
    (inc port)))
```

1つ目は閉じたマップに存在しない `:lin` を取り出しており、2つ目は `:port` に明示的な `nil` が入っているため `:or` のデフォルト値8080が使われません。
`cljsound check src` を実行すると2か所ともその場でエラーになります。

```text
$ nix run github:conao3/rust-cljsound -- check src
src/app/core.clj:6:4: error [definite-type-error]: `inc` expects Int64, got Nil (under the Malli input contract)
src/app/core.clj:10:5: error [definite-type-error]: `inc` expects Int64, got Nil
# exit status: 1
```

バージョン0.2.0では同一ファイル内だけでなく `:require` をまたいだ別名前空間でも公開関数の `:malli/schema` と `m/=>` 契約を解決できます。
さらにGitHub Code Scanning向けのSARIF出力とcomposite actionを備えているためCIにもそのまま組み込めます。


## 実在するClojure OSSでの計測結果

静的型チェッカーは誤検知が多いと現場で使われなくなるため、未改変のClojure OSS3リポジトリ合計124ファイルを使い、Linux x86-64環境で1回ウォームアップ後に5回実行した誤検知数と実行時間の中央値を計測しました。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-right" />

<col  class="org-right" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">リポジトリ</th>
<th scope="col" class="org-left">対象</th>
<th scope="col" class="org-right">ファイル数</th>
<th scope="col" class="org-right">誤検知数</th>
<th scope="col" class="org-left">中央値</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">clojure-lsp</td>
<td class="org-left"><code>lib/src</code></td>
<td class="org-right">68</td>
<td class="org-right">0</td>
<td class="org-left">131.9 ms</td>
</tr>

<tr>
<td class="org-left">clojure</td>
<td class="org-left"><code>src/clj</code></td>
<td class="org-right">49</td>
<td class="org-right">0</td>
<td class="org-left">129.4 ms</td>
</tr>

<tr>
<td class="org-left">leanfran</td>
<td class="org-left"><code>langs/Clojure/src/leanfran</code></td>
<td class="org-right">7</td>
<td class="org-right">0</td>
<td class="org-left">29.6 ms</td>
</tr>
</tbody>
</table>

スキーマ未注釈の既存コードに対する誤った警告はすべて0件でした。
68ファイル規模の `clojure-lsp` でも約132 msで終わり、 `clojure-lsp` と併用するアドオンLSPとしてエディタ上のホバー型表示とリアルタイム診断にも使えます。


# 限界と証明の範囲

clanticは現状JVM Clojure向けであり、ClojureScript対応やフィールドエイリアスや再帰スキーマは未実装です。
必要なときは `c/->malli` でMalliへ落として併用します。

cljsoundがLean 4で証明している健全性はモデル化した `clojure.core` の純粋な部分集合に限られます。
Tree-sitterによる構文解析とRust側でのファイル探索やLSP通信および実際のJVM Clojure 1.12.7との一致は証明対象外ですが、JVMとの一致は83件の差分オラクルテストで確かめています。

HTTPやJSONの検証をclanticで揃えてコード内部の契約違反をcljsoundで早めに止める構成は、既存のMalli中心のClojureプロジェクトへ段階的に導入できます。
まずは手元で試してみてください。
Clojure向けの関連ツール全体の位置づけは [ClojureエコシステムにLean 4とRustで貢献するための全体地図](/article/clojure-ecosystem) にまとめています。

