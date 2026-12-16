Title: ClojureエコシステムにLean 4とRustで貢献するための全体地図
Updated: 2026-12-10 13:57


このページはClojureエコシステムで解決したい課題、公開OSS、Clojure本体への不具合報告のつながりを整理した地図です。
Clojureの動的な書きやすさやMalliなどの既存資産を活かしつつ、Lean 4の形式検証とRust製ツールで実行時の不具合を減らします。

個別のツールや調査はそれぞれブログ記事にしていますが、単体では全体のつながりが見えにくくなります。
処理系からアプリケーション層までの位置づけを1か所にまとめており、新しいツールや記事の追加にあわせて更新していきます。

公開OSS全体の依存関係は [ポートフォリオのOSS関係図](/ja/portfolio/) に、外部リポジトリへの報告履歴は [外部OSSコントリビューション一覧](/ja/contributions/) にまとめています。

<div class="canvas-map-embed" data-map="clojure-ecosystem"></div>


# 問題意識とアプローチ

Clojureではマップやベクタといった不変データをそのまま扱い、REPLで動作を確かめながら短いコードで開発を進められます。

しかしコードベースが大きくなったりAIエージェントがコードやクエリを動的に生成したりすると、構文チェックだけでは拾い切れない不具合が目立ってきます。
具体的には次の場面で問題が起きやすくなります。

-   閉じたマップのキー名の打ち間違いや分配束縛の `:or` へ明示的に `nil` が渡るケースはclj-kondoの警告に出ず、実行時にNullPointerExceptionになります。
-   HTTPリクエストやJSONを受け取る境界では、型変換、デフォルト補完、余剰キー除去を毎回組み立てる手間がかかります。
-   GraphQLのリゾルバ層では、どのSQLが発行されてどこで権限チェックが抜けるかを実行前に確かめにくいです。
-   処理系の `clojure.core` にも、普段の単体テストでは見つかりにくい境界条件の不具合が残っています。

新しい静的型付きLispを作り直したり、既存のコードベースへ重い型注釈を強制したりはしません。
間違いやすいコアのロジックだけをLean 4で書いて性質を証明し、既存のClojureコードやMalliスキーマにそのまま組み込める形にしています。

証明した関数は自作コンパイラでClojureやRustへ変換して動かします。
開発者はLean 4を入れずに使えます。


# 1. 処理系と標準ライブラリの検証


## Clojure本体の検証と報告

まず処理系の層では、Clojure本体と標準ライブラリ `clojure.core` の振る舞いを確かめています。
対象はClojure 1.12.7です。

Java実装と `gvec.clj` の整数やビット演算をLean 4の `bv_decide` で検査し、永続データ構造とJava相互運用を差分テストで調べたところ、次の不具合が見つかりました。

-   `vector-of` を `drop` してから `reduce` すると、65505件以上で処理が終わらなくなります。
-   HAMTのハッシュ衝突ノードから `dissoc` したときに、別のキーが取り出せなくなることがあります。

この2件はask.clojure.orgへ報告し、同じ調査で見つかった `vector-of` と `reduce-kv` の件や関数型インターフェースの件もClojureのJIRAに `CLJ-2996` と `CLJ-2997` として登録されました。
検証手順と再現コードの詳細は [Clojure本体をLeanと差分テストで調べた記事](/blog/2026/8bda7e) にまとめています。


## clojure.coreの数式化とLean 4定義

標準ライブラリの各関数の入出力を数式で表した資料が [clojure.coreの関数を数式で表したチートシート](/blog/2026/76293c) です。
掲載した例はすべてClojure実機で確かめています。

Lean 4側で使える関数群として [conao3/lean-leanclove](https://github.com/conao3/lean-leanclove) も公開しています。
ライブラリには `partition-all` や `frequencies` など46個の関数をLean 4上に定義し、再利用できる性質の定理を付けています。


# 2. Malliを軸にした実行時境界と静的型検査

外部入力の検証とコード内部の検査は、Clojureで広く使われているMalliスキーマを共通の軸にしてつないでいます。


## clantic

実行時の入力を検証するClojureライブラリが [conao3/clojure-clantic](https://github.com/conao3/clojure-clantic) です。
素のClojureマップをそのままスキーマとして書けます。

型変換やデフォルト値補完、余剰キー除去と横断検証を1回の `c/validate` でまとめて実行できます。

定義したスキーマは `c/->malli` で標準のMalliベクタへ戻せるため、 `malli.json-schema` やReititといった既存のMalli対応ライブラリともそのまま組み合わせられます。


## cljsound

コード内部を静的に型検査するツールが [conao3/rust-cljsound](https://github.com/conao3/rust-cljsound) です。
型検査のコアはLean 4で証明しています。

ネイティブRustバイナリとして配布する静的型チェッカー兼LSPサーバーで、JVMなしでミリ秒単位で動きます。
関数に書かれた `:malli/schema` メタデータや `m/=>` のスキーマを名前空間をまたいで読み取ります。

実在するClojure OSSの124ファイルで試したところ、誤検知は0件でした。

GitHub Code Scanning向けのSARIF出力とGitHub Actionも用意しています。
詳しい使い方と実測結果は [clanticとcljsoundの紹介記事](/blog/2026/dfce8d) に書いています。


# 3. 検証済みコアを持つ実用ライブラリ

JVM Clojure向けのGraphQLエンジンである [conao3/clojure-grafir](https://github.com/conao3/clojure-grafir) は、検証済みのコアを組み込んだ実用ライブラリのひとつです。

クエリを実行する前に `grafir/explain` で実行計画をEDNのデータとして取り出せるため、発行されるSQLや権限チェックの条件を、DBを立ち上げずに単体テストやPR差分で確認できます。

間違いやすい権限判定と結果の組み立て処理はLean 4で書いて性質を証明し、Clojureコードへ変換して組み込んでいます。

設計と実測の詳細は [Grafirの紹介記事](/blog/2026/0e2216) に書いています。


# 4. これらを支える共通基盤


## leanfran

双方向コンパイラの [conao3/lean-leanfran](https://github.com/conao3/lean-leanfran) は、Lean 4で証明した関数をClojureやRustなどのコードへ変換します。
逆に、既存言語の関数をLean 4へ変換して性質を証明する使い方もできます。

Clojure向けの構成は [lean-cljの紹介記事](/blog/2026/4e5aa2) に、複数言語を扱う全体の仕組みは [leanfranの紹介記事](/blog/2026/23d62c) にまとめています。


## leanassay

Lean 4向けの変異テストツールが [conao3/lean-leanassay](https://github.com/conao3/lean-leanassay) です。
実装をわざと壊したコードでも定理が成り立ってしまわないかを試し、定理が実装の仕様を十分に検査できているかを調べます。

仕組みと実測結果は [leanassayの紹介記事](/blog/2026/51d6b7) で解説しています。


## lsp-touchstone

LSPサーバーとクライアントの通信が仕様どおりかを厳格に検査するツールが [conao3/rust-lsp-touchstone](https://github.com/conao3/rust-lsp-touchstone) です。

設計の詳細は [lsp-touchstoneの紹介記事](/blog/2026/ccc5ed) に書いています。


# 設計の方針と限界


## 既存ツールを置き換えない

次の領域にはすでに定番のツールがあります。

-   clj-kondoによる構文検査
-   clojure-lspによるエディタ補完
-   Malliによる実行時バリデーション

これらを置き換えるのではなく、既存ツールの出力やMalliスキーマを活かしたうえで、その先にある型エラーや実行計画の検証を補います。


## 誤検知を出さない範囲から広げる

Clojureのマクロや動的なリフレクションまで無理に型で扱おうとすると、誤検知が増えて警告が読まれなくなります。
まず誤検知0件で確実に不具合と判断できる範囲から広げます。

型を確定できない箇所では警告を出さない方針です。


## 形式証明の対象外をテストで補う

Lean 4で証明できるのはLean上のモデルが持つ性質までです。
変換器、JVMランタイム、Clojure実機との一致は証明の対象外になるため、次のテストで動作を確かめています。

-   cljsoundでClojure 1.12.7の実機と結果を比べるテスト
-   差分テスト
-   変異テスト


# 現在の位置づけ一覧

各プロジェクトの役割と関連記事の対応は次のとおりです。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">層</th>
<th scope="col" class="org-left">対象</th>
<th scope="col" class="org-left">役割</th>
<th scope="col" class="org-left">関連リンク</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">処理系と標準ライブラリ</td>
<td class="org-left">Clojure本体への報告</td>
<td class="org-left">Lean 4と差分テストによる不具合の検証と報告</td>
<td class="org-left"><a href="file:///blog/2026/8bda7e">調査記事</a> / <a href="file:///ja/contributions/">報告一覧</a></td>
</tr>

<tr>
<td class="org-left">処理系と標準ライブラリ</td>
<td class="org-left">conao3/lean-leanclove</td>
<td class="org-left">clojure.coreの46関数を定理つきでLean 4に定義</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanclove">GitHub</a></td>
</tr>

<tr>
<td class="org-left">処理系と標準ライブラリ</td>
<td class="org-left">数式チートシート</td>
<td class="org-left">clojure.coreの入出力を数式で整理し実機検証</td>
<td class="org-left"><a href="file:///blog/2026/76293c">チートシート</a></td>
</tr>

<tr>
<td class="org-left">実行時境界</td>
<td class="org-left">conao3/clojure-clantic</td>
<td class="org-left">素のマップ記法で型変換と検証を1回の呼び出しで実行</td>
<td class="org-left"><a href="https://github.com/conao3/clojure-clantic">GitHub</a> / <a href="file:///blog/2026/dfce8d">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">静的型検査とLSP</td>
<td class="org-left">conao3/rust-cljsound</td>
<td class="org-left">Lean 4で証明したコアでMalliスキーマを静的に検査</td>
<td class="org-left"><a href="https://github.com/conao3/rust-cljsound">GitHub</a> / <a href="file:///blog/2026/dfce8d">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">実用ライブラリ</td>
<td class="org-left">conao3/clojure-grafir</td>
<td class="org-left">EDNの実行計画とLean 4で証明したコアを持つGraphQLエンジン</td>
<td class="org-left"><a href="https://github.com/conao3/clojure-grafir">GitHub</a> / <a href="file:///blog/2026/0e2216">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">共通基盤</td>
<td class="org-left">conao3/lean-leanfran</td>
<td class="org-left">Lean 4とClojureやRustをつなぐ双方向コンパイラ</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanfran">GitHub</a> / <a href="file:///blog/2026/23d62c">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">共通基盤</td>
<td class="org-left">conao3/lean-leanassay</td>
<td class="org-left">壊した実装でLean 4の定理の強さを調べる変異テスト</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanassay">GitHub</a> / <a href="file:///blog/2026/51d6b7">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">共通基盤</td>
<td class="org-left">conao3/rust-lsp-touchstone</td>
<td class="org-left">LSPクライアントとサーバーの仕様検査</td>
<td class="org-left"><a href="https://github.com/conao3/rust-lsp-touchstone">GitHub</a> / <a href="file:///blog/2026/ccc5ed">紹介記事</a></td>
</tr>
</tbody>
</table>


# これからの更新

今後はcljsoundで検査できる実コードの範囲を広げ、clanticやGrafirを含む実用ライブラリの検証事例も増やす予定です。
AIエージェント向けのTree-sitter探索と常駐nREPLをまとめた [cljemberの紹介記事](/blog/2026/002908) も公開しています。

対応範囲の拡大や新しいClojure向けツールの公開にあわせて、このページと [ポートフォリオのOSS関係図](/ja/portfolio/) も更新します。

