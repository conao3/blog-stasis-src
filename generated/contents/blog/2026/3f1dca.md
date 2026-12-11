Title: Rust製Emacs実装Romacsを一次再測定し、GNU Emacsへ高速化パッチを提出した
Date: 2026-12-11 11:59
Updated: 2026-12-11 11:59
Draft: true
Tags: emacs emacs-lisp rust tree-sitter performance


RustでEmacs Lispランタイムを実装した [Romacs](https://github.com/romacs-org/romacs) の [公式ベンチマーク](https://github.com/romacs-org/romacs/blob/8f4ae40bf82f/doc/benchmarks.md) では、構文解析で最大181倍、巨大なCヘッダを開く処理で147倍という数字が並んでいます。
この差が実環境でどの程度再現するのかを確かめるため、 [Romacs v0.1.2](https://github.com/romacs-org/romacs/releases/tag/v0.1.2) とGNU Emacs 31.1を同一マシン上のバッチ33項目で一次再測定しました。

計測してみると日常操作22項目の中央値は1.7倍にとどまり、バッチで40〜139倍の大差が付いたのは3要因に集中していました。
さらに公式147倍の要因であるCの2重パーサを加えた4件をGNU Emacs側で調べると、 `keep-lines` と `c-ts-mode` の初回fontifyはElispの数十行で桁単位の高速化ができると分かったので、GNU Emacs master向けの上流パッチ2本を提出しました。

![img](../../../../resources/public/img/3f1dca-overview.svg)


# 計測環境と前提

計測はNixOS上のIntel Core Ultra 5 225Uマシンで行いました。
OSはLinux 6.18.65で、メモリは61 GiBです。

別セッションが並行稼働していたため、実行時のロードアベレージは4〜12でした。
後半のマーカー配置実験では35〜81まで上がっています。

比較対象にはRomacs v0.1.2のリリースバイナリと、ネイティブコンパイルを無効にしたGNU Emacs 31.1および有効にしたGNU Emacs 31.1の3環境を揃えました。

RomacsのリリースバイナリはNixOSの `stub-ld` 環境ではそのまま動かないため、含まれる7つのELFバイナリへ `patchelf` で `glibc` と `fontconfig` 、 `freetype` 、 `gcc.lib` のパスを設定しました。
そのうえで `--compile-lisp-tree` で978ファイルをコンパイルし、 `--world-build` を通してから `ROMACS_COMPILED_LISP=on` で計測しています。

ベンチマークにはRomacsリポジトリの [perfbench.el](https://github.com/romacs-org/romacs/blob/8f4ae40bf82f/crates/romacs-vm-gui/harness/perfbench/perfbench.el) と `perfbench-headline.el` を使い、各項目3回の中央値を取りました。
C言語のTree-sitter文法は公式と同じ `tree-sitter-c` の `3aa2995549d5` です。

23,408,917バイトのテスト用コーパスは [headline.py](https://github.com/romacs-org/romacs/blob/8f4ae40bf82f/crates/romacs-vm-gui/harness/perfbench/headline.py) と同じ手順で再構築し、全3環境で検査値の一致を確認しました。

なお本記事の計測範囲はバッチ33項目に限られ、Waylandコンポジタの `labwc` 上で測るGUIのUIフリーズ時間や初回描画時間は計測していません。
そのためGUIの描画スケジューリング差に関わる項目は、バッチで近似できる範囲だけを切り出して確認しています。


# バッチ33項目の再測定で見えた差の内訳

31項目の全体比をネイティブコンパイルなしのGNU Emacsと比べると、算術平均は25.1倍、幾何平均は4.8倍、中央値は3.7倍になりました。
一方で40倍を超える特殊条件と未確定行を除いた日常操作22項目に絞ると、算術平均は2.2倍、幾何平均と中央値はいずれも1.7倍まで縮み、ネイティブコンパイル有効のGNU Emacsでも中央値は1.6倍、幾何平均は1.7倍でした。

![img](../../../../resources/public/img/3f1dca-bench-compare.svg)

大きな倍率が出た項目と、反対にGNU Emacsが速かった項目を並べると偏りがはっきりします。
倍率はGNU Emacs 2構成のうち速いほうをRomacsで割った値です。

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
<td class="org-left"><code>syntax-ppss</code> <code>xdisp.c</code> 10編集</td>
<td class="org-left">107 ms</td>
<td class="org-left">118 ms</td>
<td class="org-left">0.8 ms</td>
<td class="org-left">139倍</td>
</tr>

<tr>
<td class="org-left"><code>keep-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">34.6 s</td>
<td class="org-left">28.2 s</td>
<td class="org-left">347 ms</td>
<td class="org-left">81倍</td>
</tr>

<tr>
<td class="org-left"><code>undo keep-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">9.76 s</td>
<td class="org-left">8.13 s</td>
<td class="org-left">103 ms</td>
<td class="org-left">79倍</td>
</tr>

<tr>
<td class="org-left"><code>undo flush-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">8.07 s</td>
<td class="org-left">8.63 s</td>
<td class="org-left">114 ms</td>
<td class="org-left">71倍</td>
</tr>

<tr>
<td class="org-left"><code>flush-lines</code> 23.4 MB 2万マーカー</td>
<td class="org-left">17.9 s</td>
<td class="org-left">14.7 s</td>
<td class="org-left">216 ms</td>
<td class="org-left">68倍</td>
</tr>

<tr>
<td class="org-left"><code>keep-lines</code> 23.4 MB マーカーなし</td>
<td class="org-left">8.42 s</td>
<td class="org-left">7.23 s</td>
<td class="org-left">125 ms</td>
<td class="org-left">58倍</td>
</tr>

<tr>
<td class="org-left"><code>syntax-ppss</code> <code>fileio.c</code> 10編集</td>
<td class="org-left">19.2 ms</td>
<td class="org-left">19.1 ms</td>
<td class="org-left">0.4 ms</td>
<td class="org-left">47倍</td>
</tr>

<tr>
<td class="org-left"><code>key x20</code> <code>fileio.c</code></td>
<td class="org-left">471 ms</td>
<td class="org-left">489 ms</td>
<td class="org-left">126 ms</td>
<td class="org-left">3.7倍</td>
</tr>

<tr>
<td class="org-left"><code>font-lock-ensure</code> <code>xdisp.c</code></td>
<td class="org-left">899 ms</td>
<td class="org-left">1.05 s</td>
<td class="org-left">356 ms</td>
<td class="org-left">2.5倍</td>
</tr>

<tr>
<td class="org-left"><code>flush-lines</code> 23.4 MB マーカーなし</td>
<td class="org-left">182 ms</td>
<td class="org-left">144 ms</td>
<td class="org-left">106 ms</td>
<td class="org-left">1.4倍</td>
</tr>

<tr>
<td class="org-left"><code>startup -Q --batch</code></td>
<td class="org-left">57 ms</td>
<td class="org-left">57 ms</td>
<td class="org-left">71 ms</td>
<td class="org-left">0.80倍</td>
</tr>

<tr>
<td class="org-left"><code>shell-command</code> 20回</td>
<td class="org-left">68 ms</td>
<td class="org-left">68 ms</td>
<td class="org-left">95 ms</td>
<td class="org-left">0.72倍</td>
</tr>

<tr>
<td class="org-left"><code>ORG-NEWS</code> <code>font-lock-ensure</code></td>
<td class="org-left">-</td>
<td class="org-left">121 ms</td>
<td class="org-left">189 ms</td>
<td class="org-left">0.64倍</td>
</tr>

<tr>
<td class="org-left"><code>visit/edit/save</code> 100 MB</td>
<td class="org-left">-</td>
<td class="org-left">370 ms</td>
<td class="org-left">619 ms</td>
<td class="org-left">0.60倍</td>
</tr>

<tr>
<td class="org-left"><code>undo keep-lines</code> マーカーなし</td>
<td class="org-left">-</td>
<td class="org-left">41 ms</td>
<td class="org-left">134 ms</td>
<td class="org-left">0.31倍</td>
</tr>
</tbody>
</table>

33項目のうち7項目ではGNU EmacsがRomacsを上回りました。
表に挙げた5項目に加え、マーカーなしの `undo flush-lines` は41 ms対84 ms、 `fileio.c` での `scan-lists` は10.2 ms対14.8 msでGNU Emacsが速く終わっています。

また高負荷時に測った6.5 MBのマーカーなし `keep-lines` はGNU Emacs 5.14秒に対してRomacs 55 msの93倍、 `subr.el` での `syntax-ppss` は132 ms対17.5 msの7.6倍でした。
`xdisp.c` での `forward-comment` は今回GNU 859 ms対Romacs 7.2 msと逆転しましたが、公式表ではGNU Emacs 32.0.50が15.6 msでRomacs 36.1 msに勝っているため、未確定扱いとして集計から外しました。


# 未コンパイル32倍の内訳と15 MBヘッダの実測

公式ベンチマークで目を引くもう2つの項目が、未コンパイルElispの32倍と15 MB Cヘッダを開く処理の147倍です。
まずElispの実行速度を100万回ループのマイクロベンチで比べたところ、1反復あたりの所要時間には次の差が出ました。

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
<td class="org-left">154 ns</td>
<td class="org-left">7.6 ns</td>
<td class="org-left">4.8 ns</td>
<td class="org-left">8.7 ns</td>
</tr>

<tr>
<td class="org-left">名前付き関数呼び出し</td>
<td class="org-left">399 ns</td>
<td class="org-left">15.2 ns</td>
<td class="org-left">15.1 ns</td>
<td class="org-left">18.2 ns</td>
</tr>

<tr>
<td class="org-left">クロージャ呼び出し</td>
<td class="org-left">539 ns</td>
<td class="org-left">20.6 ns</td>
<td class="org-left">4.5 ns</td>
<td class="org-left">23.9 ns</td>
</tr>

<tr>
<td class="org-left"><code>dolist</code> と <code>funcall</code> 10回</td>
<td class="org-left">7,635 ns</td>
<td class="org-left">224 ns</td>
<td class="org-left">18.6 ns</td>
<td class="org-left">215 ns</td>
</tr>

<tr>
<td class="org-left"><code>gethash</code></td>
<td class="org-left">203 ns</td>
<td class="org-left">30.2 ns</td>
<td class="org-left">22.7 ns</td>
<td class="org-left">28.8 ns</td>
</tr>

<tr>
<td class="org-left"><code>insert</code> と <code>delete-char</code></td>
<td class="org-left">1,045 ns</td>
<td class="org-left">929 ns</td>
<td class="org-left">848 ns</td>
<td class="org-left">1,399 ns</td>
</tr>
</tbody>
</table>

公式の32倍は読み込み時にコンパイルを済ませるRomacsとGNU Emacsのインタプリタを並べた数字です。
バイトコンパイル済みの `.elc` と比べればRomacsはほぼ同等か1.5倍ほど遅く、ネイティブコンパイル済みの `.eln` と比べるとGNU Emacsが最大12倍速く動きました。

15 MBのCヘッダをバッチ実行で開くと、GNU Emacsの既定設定ではフルパース込みで合計1.95〜2.22秒かかり、初回パースが0.91〜1.15秒、初回画面のfontifyが0.94〜0.99秒でした。
後述する `c-ts-mode-emacs-sources-support` を `nil` にすると初回画面のfontifyは0.03秒まで落ち、合計は1.03〜1.45秒になりました。

同じファイルをRomacsのバッチ実行で開くと高負荷時で3.4〜5.5秒かかり、初回パースだけで3.2〜5.3秒を要しました。
公式表の12.9 msという数字はGUI側で初回描画をフルパース完了まで待たないスケジューリングの違いによるものと見られますが、GUI環境での直接検証は行っていません。

互換性も手元で一通り確認したところ、 `cl-lib` やEIEIO、 `pcase` 、JSON、SQLite、Tree-sitterに加え、 `dash` 、 `s` 、 `markdown-mode` 、 `gptel` 、OrgのASCII書き出しは動作しました。
一方で `make-thread` と `thread-join` 、 `calc` は実装されておらず、 `load` 中の同一トップレベルフォーム内で `require` とマクロ展開を並べると失敗する制約が残っています。


# GNU Emacs側の4ボトルネックを解析して速くする

大きな倍率が付いたバッチ項目と15 MBヘッダ開きの原因を見直すと、ボトルネックは4つの箇所に絞られます。
4件それぞれの原因をGNU Emacsの実装で確認し、どこまで速くできるかを試作しました。

![img](../../../../resources/public/img/3f1dca-emacs-patches.svg)


## keep-lines の1行単位スキップ

1つ目は [lisp/replace.el](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/replace.el#L1266) の `keep-lines` です。
現行のループは一致箇所の末尾から次の正規表現検索を再開するため、 `[a-z]` のようなパターンを619,744行の23.4 MBテキストへかけると14,276,023回も検索が回ります。

しかし改行を含まない正規表現であれば、同じ行の中で2回目以降に一致しても残る行は増えません。
そこで改行を含み得る構文と検索開始位置に依存する `\=` を保守的に弾く判定関数 `replace--keep-lines-can-skip-p` を追加し、安全と判定できたときだけ次の行頭へ飛ばすパッチを作りました。

Emacsの正規表現エンジンは `[[:lower:]]` と `[[:upper:]]` で `case-fold-search` が `nil` でも現在のcase tableを参照するため、非標準のcase tableは無条件に除外します。
また `parse-sexp-lookup-properties` が有効なバッファでは改行文字に `syntax-table` テキストプロパティで単語構文が付いていると `\w` が改行に一致するので、 `\w` を含む場合も `syntax-table` テキストプロパティの有無を検査します。

このパッチで23.4 MBの `(keep-lines "[a-z]")` は9.7〜10.4秒から0.54〜0.63秒へ約17倍速くなり、検索回数も14,276,023回から530,149回へ減りました。

検証では `byte-compile-error-on-warn` を有効にしたコンパイルで警告0、既存の `replace-tests.el` 37件がすべて通っています。
加えて非標準case tableや `syntax-table` テキストプロパティを含む7設定の合計10,502ケースで旧実装との独立差分テストを回し、本文とマーカー、オーバーレイ、undoリスト、変更フックのすべてで不一致0件を確認しました。


## c-ts-mode の第2パーサをEmacsソース限定にする

2つ目は [lisp/progmodes/c-ts-mode.el](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/progmodes/c-ts-mode.el#L209) の `c-ts-mode-emacs-sources-support` です。
このオプションは既定値が `t` になっているため、Emacs本体以外のCバッファでも `FOR_EACH_*` マクロ用の第2 Cパーサが走り、 [c-ts-mode&ndash;emacs-set-ranges](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/progmodes/c-ts-mode.el#L1359) を中心とした処理が初回画面fontifyの約97%を占めます。

履歴を辿ると、当初の [b3603b84bd9c](https://github.com/emacs-mirror/emacs/commit/b3603b84bd9c) でYuan Fuさんが既定 `nil` として追加した軽量な `DEFUN` 検出を、 [200dbf7d302e](https://github.com/emacs-mirror/emacs/commit/200dbf7d302e) でEli Zaretskiiさんが既定 `t` へ改名しました。
その後の [31b58161bb5e](https://github.com/emacs-mirror/emacs/commit/31b58161bb5e) と [21361d056352](https://github.com/emacs-mirror/emacs/commit/21361d056352) で重い第2パーサが同じオプションに載っていました。

Debbugsのbug#82146でもYuan FuさんがEmacsのCソースを編集しないなら無効にするよう勧めています。
ただしEmacs開発者向けの標準サポートを落とさない方針があり、 `.dir-locals.el` はメジャーモード本体より後に読まれるため効きません。

そこで既定値を `auto` へ変え、 `c-ts-base-mode` の初期化時に親ディレクトリから `src/lisp.h` が見つかったバッファだけバッファローカルで `t` にするパッチを作りました。
このパッチを当てるとEmacsソース外の14.7 MBヘッダは2.14〜2.99秒から1.09〜1.23秒へ短縮され、初回画面のfontifyは0.96〜1.50秒から0.032〜0.033秒へ下がります。

外部へコピーした `xdisp.c` も0.46〜0.62秒から0.25〜0.26秒へ縮み、Emacsツリー内の `src/xdisp.c` では従来どおり2パーサが維持されます。
なおオプションを `nil` にしたときの20キー入力も `fileio.c` が471 msから254 msへ、 `xdisp.c` が355 msから178 msへほぼ半減しました。

こちらも `byte-compile-error-on-warn` で警告0、 `c-ts-mode-tests.el` 4件すべてが通り、ツリー内外および明示的な `t` と `nil` の挙動を確認しました。
Emacs 31でのTree-sitter全体の導入設定は [Emacs 31のTree-sitter設定記事](/blog/2026/64079b) に、組み込みモードの仕様は [emacs-docのTree-sitter Major Modes](https://emacs-doc.conao3.com/elisp/Tree_002dsitter-Major-Modes) にまとめています。


## syntax-ppss のキャッシュ再同期を試作する

3つ目は [lisp/emacs-lisp/syntax.el](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/lisp/emacs-lisp/syntax.el#L544) の `syntax-ppss-flush-cache` です。
現行実装は編集位置より後ろのキャッシュをすべて破棄するため、大きなCファイルの先頭付近を編集するたびにファイル全体を再走査します。

2万文字間隔のチェックポイントへ位置シフトと世代タグを持たせ、編集直後から解析状態が一致した地点で再同期を打ち切るElisp試作を書いたところ、 `xdisp.c` の10編集は124〜171 msから1.9〜5.1 msへ約60倍速くなりました。
`fileio.c` でも約8倍の短縮になり、ランダム72,000件と実ファイル750件の検査で不一致は0件でした。

ただし `syntax-propertize-function` が非 `nil` になる `emacs-lisp-mode` などでは構文プロパティの再計算も絡むため対象外としており、今回の2本の上流パッチには含めていません。


## 2万マーカー保持時の削除とCデータ構造

4つ目は2万個のOccurマーカーを抱えたバッファでの `keep-lines` と `flush-lines` 、およびそのundoです。
GNU Emacsのマーカー管理 `BUF_MARKERS` は単方向リストになっており、 `delete-region` を1回呼ぶたびに [src/insdel.c](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/src/insdel.c#L256) のマーカー位置調整と [src/undo.c](https://github.com/emacs-mirror/emacs/blob/ded982d4836c/src/undo.c#L131) のundo記録で全マーカーを2回走査します。

23.4 MBのコーパスで発生する80,301回の削除は連続する非一致行をまとめて消す最小回数に達しているため、Elisp側の工夫では走査回数を減らせません。
50,000回削除する実験ではマーカー0個なら0.084秒のところ、2万個のマーカーを連続確保すると2.72秒に伸びました。

さらにOccurのようにマーカー同士のあいだへ他オブジェクトが挟まる散在配置を再現すると、3.8秒だった処理が間4個で30.0秒、間32個では85.7秒まで悪化しました。
単方向リストのポインタ追跡によるキャッシュミスだけで連続確保時の約11〜32倍、散在実験の基準値からも約8〜23倍の差が開きます。

このボトルネックを解消するには、C側でインターバル木 `itree.c` へ統合して計算量を `O(log M + k)` に落とすか、マーカーを連続配列化してキャッシュ効率を上げるか、複数範囲を一括削除するCプリミティブを設ける必要があります。


# 提出した2パッチと残る課題

変更範囲が小さく安全性を機械検証できた `keep-lines` と `c-ts-mode-emacs-sources-support` の2件は、GNU Emacs masterの `ded982d4836c` 基準でパッチを作成して `bug-gnu-emacs@gnu.org` へ提出し、Debbugsの `bug#82440` と `bug#82441` として受け付けられました。
Rustによる全面書き換えが効くのは2万マーカーのCデータ構造やGUIの別スレッド描画といった実行基盤ですが、ベンチマークで目立つ4要因のうち `keep-lines` は約17倍、 `c-ts-mode` の初回画面fontifyは約30倍と、GNU Emacs側のElispと既定値の見直しだけで大きく縮められます。

