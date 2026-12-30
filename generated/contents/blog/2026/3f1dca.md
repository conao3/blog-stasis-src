Title: 「最大181倍」のRomacsとGNU Emacs 31.1の.elnを実測比較: Lispループは最大7.5倍速く、keep-linesの2.4倍高速化パッチもマージ
Date: 2026-12-11 11:59
Updated: 2026-12-29 12:57
Tags: emacs emacs-lisp rust tree-sitter performance emacs-31 romacs byte-compile differential-testing testing oss-contribution c
Summary: Romacs v0.1.2とGNU Emacs 31.1の.elnを実測比較。Lispループは.elnが最大7.5倍速い処理もあり、解析からkeep-linesの2.4倍高速化パッチbug#82440が取り込まれました。


RustでEmacs Lispランタイムを実装した [Romacs](https://github.com/romacs-org/romacs) について、作者のThanos Apolloさんが書いた [紹介記事](https://thanosapollo.org/posts/romacs-intro/) が [Hacker News](https://news.ycombinator.com/item?id=50823234) で話題になっていました。
紹介記事のタイトルには「180x Faster」と掲げられています。
Romacsの [公式ベンチマーク](https://github.com/romacs-org/romacs/blob/8f4ae40bf82f/doc/benchmarks.md) にも構文解析で最大181倍、巨大なCヘッダを開く処理で147倍という数字が並んでいます。

HNのコメント欄には、平均の180倍は `keep-lines` の特殊ケースが1200倍速くなっていることで引き上げられていて、中央値は2.4倍だという [指摘](https://news.ycombinator.com/item?id=50846417) も付いていました。
ファイル入出力やスクロール、カーソル移動のような日常の操作では1.4倍に近く、こうした見せ方では道具を信用しにくくなるという内容です。

公式の数字と日常の操作の差を確かめるため、 [Romacs v0.1.2](https://github.com/romacs-org/romacs/releases/tag/v0.1.2) とGNU Emacs 31.1を独立したクラウド環境で並べて測りました。

日常の編集操作は中央値1.6倍でした。
大きく差が開くのは特定の4つの処理に集中しており、そのうちGNU Emacs側のElispと設定で扱える2件を [bug#82440](https://debbugs.gnu.org/82440) と [bug#82441](https://debbugs.gnu.org/82441) として送りました。

`keep-lines` の高速化パッチは23 MBのLispソースで約2.4倍速くなり、Emacs `master` のコミット `cc899472f0b3` にマージされました。
`c-ts-mode-emacs-sources-support` もコミット `f8150ad1515a` でdocstringに案内が入り、Emacs本体以外のCファイルでは `nil` へ設定すれば解決します。

<div class="github-card" data-repo="romacs-org/romacs"><a href="https://github.com/romacs-org/romacs"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>romacs-org/<strong>romacs</strong></span></span><span class="github-card-description">A Lisp machine in Rust with native agent orchestration.</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #c065db"></span>Emacs Lisp</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/3f1dca-overview.svg)


# RomacsとGNU Emacs 31.1の実測比較

Romacsリポジトリの [perfbench.el](https://github.com/romacs-org/romacs/blob/8f4ae40bf82f/crates/romacs-vm-gui/harness/perfbench/perfbench.el) と `perfbench-headline.el` を使い、バイトコード版とネイティブコンパイル版のGNU Emacs 31.1、Romacs v0.1.2の3環境で41項目を3回ずつ測って中央値を取りました。
計測はIntel Xeon 4コアと15 GiBメモリの独立したLinux環境で行い、23.4 MBのテスト用コーパスも公式の [headline.py](https://github.com/romacs-org/romacs/blob/8f4ae40bf82f/crates/romacs-vm-gui/harness/perfbench/headline.py) と同じ手順で構築しています。

![img](../../../../resources/public/img/3f1dca-bench-compare.svg)

傾向ははっきり2つに分かれます。
日常操作22項目の中央値は1.6倍にとどまり、 `dired` や `ORG-NEWS` のハイライト、 `c-mode` でのキー入力など7項目とプロセス起動ではGNU Emacsのほうが速く終わりました。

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
<th scope="col" class="org-left">項目</th>
<th scope="col" class="org-left">GNU バイトコード</th>
<th scope="col" class="org-left">GNU ネイティブ</th>
<th scope="col" class="org-left">Romacs</th>
<th scope="col" class="org-left">倍率</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><code>syntax-ppss</code> <code>xdisp.c</code> <code>c-ts-mode</code></td>
<td class="org-left">146 ms</td>
<td class="org-left">146 ms</td>
<td class="org-left">0.8 ms</td>
<td class="org-left">184倍</td>
</tr>

<tr>
<td class="org-left"><code>undo flush-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">10.36 s</td>
<td class="org-left">11.39 s</td>
<td class="org-left">108 ms</td>
<td class="org-left">106倍</td>
</tr>

<tr>
<td class="org-left"><code>undo keep-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">12.01 s</td>
<td class="org-left">12.04 s</td>
<td class="org-left">137 ms</td>
<td class="org-left">88倍</td>
</tr>

<tr>
<td class="org-left"><code>keep-lines</code> 23.4 MB マーカーなし</td>
<td class="org-left">9.24 s</td>
<td class="org-left">8.51 s</td>
<td class="org-left">162 ms</td>
<td class="org-left">53倍</td>
</tr>

<tr>
<td class="org-left"><code>flush-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">21.75 s</td>
<td class="org-left">21.85 s</td>
<td class="org-left">468 ms</td>
<td class="org-left">47倍</td>
</tr>

<tr>
<td class="org-left"><code>syntax-ppss</code> <code>fileio.c</code> <code>c-ts-mode</code></td>
<td class="org-left">27 ms</td>
<td class="org-left">27 ms</td>
<td class="org-left">0.6 ms</td>
<td class="org-left">47倍</td>
</tr>

<tr>
<td class="org-left"><code>keep-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">33.98 s</td>
<td class="org-left">33.19 s</td>
<td class="org-left">852 ms</td>
<td class="org-left">39倍</td>
</tr>

<tr>
<td class="org-left"><code>key x20</code> <code>fileio.c</code> <code>c-ts-mode</code></td>
<td class="org-left">461 ms</td>
<td class="org-left">455 ms</td>
<td class="org-left">167 ms</td>
<td class="org-left">2.7倍</td>
</tr>

<tr>
<td class="org-left"><code>font-lock-ensure</code> <code>xdisp.c</code> <code>c-ts-mode</code></td>
<td class="org-left">953 ms</td>
<td class="org-left">909 ms</td>
<td class="org-left">379 ms</td>
<td class="org-left">2.4倍</td>
</tr>

<tr>
<td class="org-left"><code>flush-lines</code> 23.4 MB マーカーなし</td>
<td class="org-left">182 ms</td>
<td class="org-left">175 ms</td>
<td class="org-left">111 ms</td>
<td class="org-left">1.6倍</td>
</tr>

<tr>
<td class="org-left"><code>shell-command</code> 20回</td>
<td class="org-left">24 ms</td>
<td class="org-left">23 ms</td>
<td class="org-left">28 ms</td>
<td class="org-left">0.8倍</td>
</tr>

<tr>
<td class="org-left"><code>ORG-NEWS</code> <code>font-lock-ensure</code></td>
<td class="org-left">188 ms</td>
<td class="org-left">152 ms</td>
<td class="org-left">224 ms</td>
<td class="org-left">0.7倍</td>
</tr>

<tr>
<td class="org-left"><code>undo keep-lines</code> マーカーなし</td>
<td class="org-left">73 ms</td>
<td class="org-left">67 ms</td>
<td class="org-left">95 ms</td>
<td class="org-left">0.7倍</td>
</tr>

<tr>
<td class="org-left"><code>dired</code> 5,000ファイル</td>
<td class="org-left">116 ms</td>
<td class="org-left">108 ms</td>
<td class="org-left">174 ms</td>
<td class="org-left">0.6倍</td>
</tr>

<tr>
<td class="org-left"><code>undo flush-lines</code> マーカーなし</td>
<td class="org-left">39 ms</td>
<td class="org-left">46 ms</td>
<td class="org-left">81 ms</td>
<td class="org-left">0.6倍</td>
</tr>

<tr>
<td class="org-left"><code>key x20</code> <code>fileio.c</code> <code>c-mode</code></td>
<td class="org-left">34 ms</td>
<td class="org-left">32 ms</td>
<td class="org-left">150 ms</td>
<td class="org-left">0.2倍</td>
</tr>
</tbody>
</table>

表のほかにバッチ起動のプロセス全体時間はGNUバイトコード版が24 ms、ネイティブ版が48 msなのに対し、Romacsは1.10秒かかりました。
一方で `c-ts-mode` の `xdisp.c` での `forward-comment` は794 ms対14 msの58倍、 `subr.el` での `syntax-ppss` は139 ms対15 msの9.4倍でRomacsが上回っています。


# 未コンパイル32倍の内訳と15 MBヘッダの実測

公式ベンチマークで目を引くもう1つの数字が未コンパイルElispの32倍です。
100万回ループのマイクロベンチで1反復あたりの時間を比べると、内訳は次のとおりでした。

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
<th scope="col" class="org-left">マイクロベンチ</th>
<th scope="col" class="org-left">GNU インタプリタ</th>
<th scope="col" class="org-left">GNU <code>.elc</code></th>
<th scope="col" class="org-left">GNU <code>.eln</code></th>
<th scope="col" class="org-left">Romacs</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">空ループ</td>
<td class="org-left">146.4 ns</td>
<td class="org-left">9.2 ns</td>
<td class="org-left">2.9 ns</td>
<td class="org-left">5.2 ns</td>
</tr>

<tr>
<td class="org-left">名前付き関数呼び出し</td>
<td class="org-left">414.2 ns</td>
<td class="org-left">26.9 ns</td>
<td class="org-left">11.8 ns</td>
<td class="org-left">12.1 ns</td>
</tr>

<tr>
<td class="org-left">クロージャ呼び出し</td>
<td class="org-left">462.3 ns</td>
<td class="org-left">30.6 ns</td>
<td class="org-left">3.9 ns</td>
<td class="org-left">18.3 ns</td>
</tr>

<tr>
<td class="org-left"><code>dolist</code> と <code>funcall</code> 10回</td>
<td class="org-left">7,131.8 ns</td>
<td class="org-left">258.1 ns</td>
<td class="org-left">28.8 ns</td>
<td class="org-left">216.2 ns</td>
</tr>

<tr>
<td class="org-left"><code>gethash</code></td>
<td class="org-left">261.2 ns</td>
<td class="org-left">46.3 ns</td>
<td class="org-left">17.3 ns</td>
<td class="org-left">27.3 ns</td>
</tr>

<tr>
<td class="org-left"><code>insert</code> と <code>delete-char</code></td>
<td class="org-left">1,510.0 ns</td>
<td class="org-left">1,157.3 ns</td>
<td class="org-left">1,072.3 ns</td>
<td class="org-left">1,335.4 ns</td>
</tr>
</tbody>
</table>

32倍という数字は読み込み時にコンパイルを済ませるRomacsとGNU Emacsのインタプリタを並べたものです。
バイトコンパイル済みの `.elc` と比べるとRomacsは関数呼び出しでやや速い一方、ネイティブコンパイル済みの `.eln` ではGNU Emacsが `dolist` と `funcall` で7.5倍、クロージャ呼び出しで4.7倍速く動きます。

15 MBの生成Cヘッダをバッチで開く処理も測ったところ、GNU Emacsの既定設定では合計4.67秒かかり、そのうち4.22秒を初回パースが占めます。
後述する `c-ts-mode-emacs-sources-support` を `nil` にして第2パーサを止めると初回パースは2.06秒、合計は2.51秒まで半減し、Romacsのバッチ実行1.92秒へ一気に近づきます。


# GNU Emacs側の4ボトルネックと改善

大きく差が付いた処理の原因をGNU Emacsのコードで追うと、ボトルネックは4つに絞られました。

![img](../../../../resources/public/img/3f1dca-emacs-patches.svg)


## keep-lines の行頭再走査を省く高速化

1つ目は [lisp/replace.el](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/replace.el#L1266) の `keep-lines` です。
従来のループは一致した末尾から検索を再開し、一致のたびに行頭を探し直します。

[bug#82440](https://debbugs.gnu.org/82440) に最初に出した正規表現解析版では、改行に一致しないパターンを `replace--keep-lines-can-skip-p` で判定して次の行頭へ飛ばしました。
この案は23.4 MBコーパスを11.97秒から0.72秒へ16.6倍速くしましたが、審査で反例が出ました。

Juri Linkovさんから、 `syntax-propertize-function` が改行へ単語構文を付けたバッファで `"x\|a\wb"` を検索する例が示されました。
1行目の `x` 一致だけで次行へ飛ぶと、改行をまたぐ2行目の一致を取りこぼします。

そこで正規表現の中身を一切解析しないv2パッチへ書き直しました。
一致の終端が行頭 `start` より前にある間は毎回の `(forward-line 0)` を省き、1行分の削除をまとめて処理する方式です。

この修正で23 MBのEmacs Lispソース全体に対する `(keep-lines "defun")` は5.7秒から2.4秒へ約2.4倍速くなりました。
20,000件の差分テストで不一致0件を確認し、Emacs `master` の [cc899472f0b3](https://github.com/emacs-mirror/emacs/commit/cc899472f0b3) としてマージされています。


## c-ts-mode の第2パーサをEmacsソース限定にする

2つ目は [lisp/progmodes/c-ts-mode.el](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/progmodes/c-ts-mode.el#L209) の `c-ts-mode-emacs-sources-support` です。
既定値が `t` のため、Emacs本体以外の普通のCファイルでも `FOR_EACH_*` マクロ用の第2パーサが動き、 [`c-ts-mode--emacs-set-ranges`](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/progmodes/c-ts-mode.el#L1359) を含む処理がファイルを開く時間を約2倍にします。

この設定は [b3603b84bd9c](https://github.com/emacs-mirror/emacs/commit/b3603b84bd9c) でYuan Fuさんが既定 `nil` の軽量な `DEFUN` 検出として追加しました。
その後に [200dbf7d302e](https://github.com/emacs-mirror/emacs/commit/200dbf7d302e) でEli Zaretskiiさんが改名して既定を `t` に変え、 [31b58161bb5e](https://github.com/emacs-mirror/emacs/commit/31b58161bb5e) と [21361d056352](https://github.com/emacs-mirror/emacs/commit/21361d056352) で重い第2パーサも同じオプションに載りました。

Debbugsの [bug#82146](https://debbugs.gnu.org/82146) でも、Yuan FuさんはEmacsのCソースを編集しないなら無効にするよう勧めています。
そこで親ディレクトリに `src/lisp.h` があるバッファだけ自動で `t` にする `auto` 既定値パッチを作り、 [bug#82441](https://debbugs.gnu.org/82441) として提案しました。

ただEmacsツリー外の単体ファイルへの対応や判定ヒューリスティクスの複雑さから、Eli Zaretskiiさんの判断で `auto` 案は見送りになりました。
代わりに `c-ts-mode-emacs-sources-support` のdocstringへEmacs自身のCソースを編集しないなら `nil` に設定すると高速になる旨を明記する修正 [f8150ad1515a](https://github.com/emacs-mirror/emacs/commit/f8150ad1515a) で完了しています。

手元の設定に `(setopt c-ts-mode-emacs-sources-support nil)` を1行足すだけで効果が出ます。
外部の15 MBヘッダは4.51秒から2.53秒へ、外部の `xdisp.c` は339 msから209 msへ短縮されました。
中盤での20キー編集も `fileio.c` が463 msから238 msへ、 `xdisp.c` が330 msから167 msへほぼ半減します。

Emacs 31でのTree-sitter全体の導入設定は [Emacs 31のTree-sitter設定記事](/blog/2026/64079b) に、組み込みモードの仕様は [emacs-docのTree-sitter Major Modes](https://emacs-doc.conao3.com/elisp/Tree_002dsitter-Major-Modes) にまとめています。


## syntax-ppss のキャッシュ再同期を試作する

3つ目は [lisp/emacs-lisp/syntax.el](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/emacs-lisp/syntax.el#L544) の `syntax-ppss-flush-cache` です。
編集位置より後ろのキャッシュをすべて破棄する実装のため、大きなCファイルの先頭付近を編集するたびにファイル全体を再走査します。

2万文字ごとのチェックポイントを位置シフトと世代タグで管理し、解析状態が一致した地点で再同期を打ち切るElisp試作を書くと、 `xdisp.c` の10編集は約60倍、 `fileio.c` は約8倍速くなりました。
72,750件の検査で不一致はありませんでしたが、 `syntax-propertize-function` を使うモードでの扱いまで詰める必要があるため試作にとどめています。


## 2万マーカー保持時の削除とCデータ構造

4つ目は2万個のOccurマーカーを抱えた状態での `keep-lines` と `flush-lines` 、そのundoです。
GNU Emacsのマーカー管理 `BUF_MARKERS` は単方向リストになっており、 `delete-region` を1回呼ぶたびに [src/insdel.c](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/src/insdel.c#L256) と [src/undo.c](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/src/undo.c#L131) で全マーカーを2回走査します。

50,000回削除する実験ではマーカー0個なら32 msで終わるところ、2万個のマーカーを保持するだけで1.86秒と約58倍に膨らみました。
23.4 MBコーパスの80,301回削除はすでに最小回数に達しているためElispだけでは解消できず、C側でインターバル木 `itree.c` への統合や連続配列化、一括削除プリミティブの導入が必要です。


# Romacsの互換性と見えてきた住み分け

手元でパッケージ互換性も試したところ、 `cl-lib` やEIEIO、 `pcase` 、JSONとSQLite、Tree-sitterに加え、 `dash` と `s` 、 `markdown-mode` と `gptel` 、OrgのASCII書き出しはそのまま動きました。
一方で `make-thread` や `calc` は未実装で、 `load` 中の同一トップレベルフォーム内で `require` とマクロ展開を並べると失敗する制約が残っています。

2万マーカーのCデータ構造やGUIの別スレッド描画はRustで設計から組み直せる領域ですが、ベンチマークで目立っていた差の多くはGNU Emacs側のElispと設定の見直しだけでも大きく縮まります。
[bug#82440](https://debbugs.gnu.org/82440) の `keep-lines` 高速化は `master` へ入り、 [bug#82441](https://debbugs.gnu.org/82441) もdocstringの案内と `(setopt c-ts-mode-emacs-sources-support nil)` の設定で解消できる状態です。

最新のGNU Emacs本体とパッケージ動向は [Emacs 31の新機能紹介記事](/blog/2026/a0c17f) と [Elispore](https://s.conao3.com/tools/elispore/) でも確認できます。

