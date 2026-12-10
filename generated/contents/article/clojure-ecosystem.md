Title: ClojureエコシステムにLean 4とRustで貢献するための全体地図
Updated: 2026-12-09 20:15
Draft: true


このページは私がClojureエコシステムに対して何を解決したいのかと、これまでに公開したOSSや上流への報告がどうつながるのかを整理した地図です。
Clojureの動的な書き味やMalliなどの既存資産を壊さずに、Lean 4の形式検証とRustの高速なツールで安全性を段階的に引き上げることを目指しています。

個別のツールや調査はブログ記事として書いてきましたが、1本ずつ読むと単発の実験に見えてしまいます。
そこで処理系からアプリケーション層までの位置づけを1か所にまとめ、新しくツールや記事が増えたときに更新していくページにしました。

公開OSS全体の依存関係は [ポートフォリオのOSS関係図](/ja/portfolio/) にあります。
外部リポジトリへの報告履歴は [外部OSSコントリビューション一覧](/ja/contributions/) に並べています。

![img](../../../resources/public/img/clojure-ecosystem-map.svg)


# 問題意識とアプローチ

Clojureではマップやベクタといった不変データをそのまま扱えます。
REPLで動作を確かめながら短いコードで開発を進められる一方で、コードベースが大きくなるにつれて、あるいはAIエージェントがコードやクエリを動的に生成する場面が増えるにつれて、構文チェックだけでは拾い切れない不具合が目立つようになります。

たとえば閉じたマップのキー名の打ち間違いや、分配束縛の `:or` に明示的な `nil` が渡る不具合はclj-kondoの警告に出ないまま実行時のNullPointerExceptionになります。

HTTPリクエストやJSONを受け取る境界では型変換とデフォルト補完と余剰キー除去を毎回組み立てる手間がかかり、GraphQLのリゾルバ層ではどのSQLが発行されてどこで権限チェックが抜けるかを実行前に確かめにくいです。
処理系の `clojure.core` にも、普段の単体テストでは踏み抜きにくい境界条件の不具合が残っています。

新しい静的型付きLispは作り直しません。
既存のコードベースへ重い型注釈を強制することもせず、間違いやすいコアのロジックだけをLean 4で書いて性質を証明し、既存のClojureコードやMalliスキーマへそのまま差し込める形で提供します。

証明した関数は自作コンパイラでClojureやRustへ変換して動かします。
開発者はLean 4を入れずに使えます。


# 1. 処理系と標準ライブラリの検証

最下層ではClojure処理系本体と標準ライブラリ `clojure.core` の振る舞いを確かめています。
Clojure 1.12.7のJava実装と `gvec.clj` を対象に、整数とビット演算をLean 4の `bv_decide` で検査し、永続データ構造とJava相互運用を差分テストにかけました。

その結果、 `vector-of` を `drop` してから `reduce` すると65505件以上で処理が終わらない不具合や、HAMTのハッシュ衝突ノードから `dissoc` したときに別のキーへ到達できなくなる不具合などが見つかりました。
これらはClojureのJIRAの `CLJ-2996` や `CLJ-2997` とask.clojure.orgへ報告しており、検証手順と再現コードの詳細は [Clojure本体をLeanと差分テストで調べた記事](/blog/2026/8bda7e) にまとめています。

標準ライブラリの整理も並行しています。

1つは各関数の入出力を数式として並べて全例をClojure実機で検証した [clojure.coreの関数を数式で表したチートシート](/blog/2026/76293c) です。
もう1つは [conao3/lean-leanclove](https://github.com/conao3/lean-leanclove) で、 `partition-all` や `frequencies` など46個の関数をLean 4上に定義し、再利用できる性質の定理を付けています。


# 2. Malliを軸にした実行時境界と静的型検査

外部入力を受け取る境界とコード内部の安全性は、すでにClojure界隈で広く使われているMalliスキーマを共通の軸にしてつないでいます。

実行時境界を受け持つのが [conao3/clojure-clantic](https://github.com/conao3/clojure-clantic) です。
静的型検査は [conao3/rust-cljsound](https://github.com/conao3/rust-cljsound) が受け持っています。

clanticは素のClojureマップをそのままスキーマとして書き、型変換とデフォルト値補完と余剰キー除去と横断検証を1回の `c/validate` で終わらせるライブラリです。
定義したスキーマは `c/->malli` で標準のMalliベクタへ戻せるため、 `malli.json-schema` やReititといった既存のMalli資産と分断されません。

cljsoundは型検査のコアをLean 4で証明しています。
ネイティブRustバイナリとして配布する静的型チェッカー兼LSPサーバーで、JVMなしでミリ秒単位で動き、既存の関数に書かれた `:malli/schema` メタデータや `m/=>` のスキーマを名前空間をまたいで読み取ります。

実在するClojure OSSのコード124ファイルに対する検証では誤検知0件を確認しており、GitHub Code Scanning向けのSARIF出力とGitHub Actionも用意しました。
詳しい使い方と実測結果は [clanticとcljsoundの紹介記事](/blog/2026/dfce8d) に書いています。


# 3. 検証済みコアを持つ実用ライブラリ

実用ライブラリにも検証済みコアを組み込んでいます。

その代表が [conao3/clojure-grafir](https://github.com/conao3/clojure-grafir) です。
JVM Clojure向けのGraphQLエンジンであり、クエリを実行する前に `grafir/explain` で実行計画をEDNのデータとして取り出せるため、発行されるSQLや権限チェックの条件をDBなしで単体テストやPR差分で確認できます。

権限判定と結果の組み立てという間違いやすい部分はLean 4で書いて性質を証明し、Clojureコードへ変換して組み込んでいます。


# 4. これらを支える共通基盤

これらのツールは3つの共通基盤の上で組み立てています。

1つ目は双方向コンパイラの [conao3/lean-leanfran](https://github.com/conao3/lean-leanfran) です。
Lean 4で証明した関数をClojureやRustなどのコードへ変換する一方で、既存言語の関数をLean 4へ写して性質を証明する逆方向にも対応しています。

先行してClojure専用に作った [lean-cljの紹介記事](/blog/2026/4e5aa2) から発展させ、複数言語を扱う仕組みは [leanfranの紹介記事](/blog/2026/23d62c) にまとめています。

2つ目は変異テストツールの [conao3/lean-leanassay](https://github.com/conao3/lean-leanassay) です。
Lean 4向けのツールで、実装を意図的に壊して定理へ流し、その破壊で証明が失敗するかを確かめることで、定理が本当に実装を縛れているかを計測しており、仕組みと実測結果は [leanassayの紹介記事](/blog/2026/51d6b7) で解説しています。

3つ目はLSP仕様検査ツールの [conao3/rust-lsp-touchstone](https://github.com/conao3/rust-lsp-touchstone) です。
LSPサーバーとクライアントの通信が仕様どおりかを厳格に検査でき、設計の詳細は [lsp-touchstoneの紹介記事](/blog/2026/ccc5ed) に書いています。


# 設計の線引きと限界

やらないこともあらかじめ決めています。

clj-kondoやclojure-lspやMalliがすでに上手く解いている構文検査やエディタ補完や実行時バリデーションは置き換えず、それぞれの出力やスキーマを前提にしてその先にある型エラーや実行計画の検証を補います。

Clojureのマクロや動的なリフレクションをすべて型で覆おうとすると、誤検知が増えて普段の開発を邪魔します。
まず誤検知0件で確実に不具合と断言できる範囲から広げ、判断できない箇所は黙る方針です。

形式証明の範囲も誇張しません。
Lean 4で証明できるのはLean上のモデルに対する性質までであり、変換器やJVMランタイムやClojure実機との一致は証明の外にあるため、cljsoundのClojure 1.12.7オラクルや差分テストや変異テストで裏付けを取ります。


# 現在の位置づけ一覧

この記事を書いた時点での各プロジェクトと関連記事の対応は次のとおりです。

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
<td class="org-left">Lean 4と差分テストによる不具合検証と報告</td>
<td class="org-left"><a href="file:///blog/2026/8bda7e">調査記事</a> / <a href="file:///ja/contributions/">報告一覧</a></td>
</tr>

<tr>
<td class="org-left">処理系と標準ライブラリ</td>
<td class="org-left">conao3/lean-leanclove</td>
<td class="org-left">clojure.coreの46関数を定理つきでLean 4へ移植</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanclove">GitHub</a></td>
</tr>

<tr>
<td class="org-left">処理系と標準ライブラリ</td>
<td class="org-left">数式チートシート</td>
<td class="org-left">clojure.coreの仕様を数式で整理し実機検証</td>
<td class="org-left"><a href="file:///blog/2026/76293c">チートシート</a></td>
</tr>

<tr>
<td class="org-left">実行時境界</td>
<td class="org-left">conao3/clojure-clantic</td>
<td class="org-left">素のマップ記法で変換と検証と整形を1呼び出しで実行</td>
<td class="org-left"><a href="https://github.com/conao3/clojure-clantic">GitHub</a> / <a href="file:///blog/2026/dfce8d">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">静的型検査とLSP</td>
<td class="org-left">conao3/rust-cljsound</td>
<td class="org-left">Lean 4証明済みコアでMalliスキーマを静的に検査</td>
<td class="org-left"><a href="https://github.com/conao3/rust-cljsound">GitHub</a> / <a href="file:///blog/2026/dfce8d">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">実用ライブラリ</td>
<td class="org-left">conao3/clojure-grafir</td>
<td class="org-left">EDNで実行計画を確かめられるLean 4検証コアのGraphQLエンジン</td>
<td class="org-left"><a href="https://github.com/conao3/clojure-grafir">GitHub</a></td>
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
<td class="org-left">Lean 4の定理が実装を縛れているか調べる変異テスト</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanassay">GitHub</a> / <a href="file:///blog/2026/51d6b7">紹介記事</a></td>
</tr>

<tr>
<td class="org-left">共通基盤</td>
<td class="org-left">conao3/rust-lsp-touchstone</td>
<td class="org-left">LSPクライアントとサーバーの仕様適合検査</td>
<td class="org-left"><a href="https://github.com/conao3/rust-lsp-touchstone">GitHub</a> / <a href="file:///blog/2026/ccc5ed">紹介記事</a></td>
</tr>
</tbody>
</table>


# これからの更新

今後はcljsoundの対応範囲を広げます。
clanticやGrafirを含む実用ライブラリの検証事例も増やし、各プロジェクトで対応範囲が広がったり新しいClojure向けツールが増えたりしたタイミングで、このページと [ポートフォリオのOSS関係図](/ja/portfolio/) をあわせて更新していきます。

