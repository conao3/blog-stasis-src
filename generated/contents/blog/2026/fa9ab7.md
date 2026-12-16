Title: MetaのLean 4形式検証スキルcode-proofをnginxのQUICパーサで試す
Date: 2026-12-15 15:55
Updated: 2026-12-15 15:55
Draft: true
Tags: lean formal-verification c nginx quic compcert code-proof proofcert differential-testing testing nixos ai-agent lean-leanfran lean-leanassay


Metaが2026年12月14日にコーディングエージェント向けのLean 4形式検証スキル [code-proof](https://github.com/facebookresearch/code-proof) を公開しました。
AIエージェントがプログラムの動作をLean 4で扱い、反例を元のコードで再現してバグを確定するBreezeと、CompCert 3.17の `Csem` 上でCコードを検証するCertの仕組みを1つのリポジトリに収めています。

この記事では `nginx/nginx` のQUIC可変長整数パーサ `ngx_quic_parse_int` を対象に選び、NixOSとLean 4.35.0の環境でBreezeとCertの両方を実際に動かした結果を比べます。
手書きモデル化の記述負担、証明着手前に命題をハッシュ固定する監査の仕組み、CompCertへの機械抽出で現れたSafeCの1行書き換え制約、そして [leanfran](https://github.com/conao3/lean-leanfran) や [leanassay](https://github.com/conao3/lean-leanassay) との役割の違いを実測データで整理します。

<div class="github-card" data-repo="facebookresearch/code-proof"><a href="https://github.com/facebookresearch/code-proof"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>facebookresearch/<strong>code-proof</strong></span></span><span class="github-card-description">Agentic skill that find bugs in real code with Lean 4, and prove their absence in C</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/fa9ab7-overview.svg)


# code-proofの3レーンと今回検証するnginxのC関数

[Metaの公式ブログ](https://research.meta.ai/blog/code-proof-for-everybody/) とリポジトリのREADMEを見ると、 `code-proof` は目的と所要時間に応じて3つのレーンを使い分ける設計になっています。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<tbody>
<tr>
<td class="org-left">レーン</td>
<td class="org-left">主な目的</td>
<td class="org-left">モデルの作り方</td>
<td class="org-left">対象言語</td>
<td class="org-left">所要時間の目安</td>
</tr>

<tr>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
</tr>

<tr>
<td class="org-left">Breeze</td>
<td class="org-left">数関数の素早いバグ探索</td>
<td class="org-left"><a href="https://github.com/facebookresearch/leanified-hoare-logic">LHL</a> へ手書き翻訳し近似を台帳へ記録</td>
<td class="org-left">任意</td>
<td class="org-left">数分</td>
</tr>

<tr>
<td class="org-left">Flight</td>
<td class="org-left">複数関数やプロトコルの検証</td>
<td class="org-left">ASTから実行可能セマンティクスへ機械変換</td>
<td class="org-left">15言語の雛形</td>
<td class="org-left">数日から数週間</td>
</tr>

<tr>
<td class="org-left">Cert</td>
<td class="org-left">Cの未定義動作不在と事後条件の証明</td>
<td class="org-left"><a href="https://github.com/facebookresearch/proofcert">proofcert</a> でCompCert <code>Csem</code> へ機械抽出</td>
<td class="org-left">Linux x86_64のC</td>
<td class="org-left">数日から数週間</td>
</tr>
</tbody>
</table>

BreezeとFlightは主にバグ発見を目的としており、見つかった反例は元のコードで再現して初めて確定します。
CertはC言語に絞る代わりに手書きモデルを介さずCompCert 3.17の形式意味論 `Csem` に基づいて未定義動作の不在と事後条件を検査します。

今回の検証対象には `nginx/nginx` の [ngx\_quic\_parse\_int](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic_transport.c#L144-L171) を選びました。
[RFC 9000第16節](https://datatracker.ietf.org/doc/html/rfc9000#section-16) で定義されるQUICの可変長整数をデコードする関数であり、ポインタ比較、ビット演算、符号なしキャスト、ループを含む28行のCコードです。

```c
static ngx_inline u_char *
ngx_quic_parse_int(u_char *pos, u_char *end, uint64_t *out)
{
    u_char      *p;
    uint64_t     value;
    ngx_uint_t   len;

    if (pos >= end) {
        return NULL;
    }

    p = pos;
    len = 1 << (*p >> 6);

    value = *p++ & 0x3f;

    if ((size_t)(end - p) < (len - 1)) {
        return NULL;
    }

    while (--len) {
        value = (value << 8) + *p++;
    }

    *out = value;

    return p;
}
```

最初のバイトの上位2ビットが長さ1、2、4、8バイトを決め、残りが不足していれば `NULL` を返し、足りていれば先頭6ビットと後続バイトをビッグエンディアンで結合して `*out` へ書き込みます。
外部入力を直接読む小さなパーサなので、手書きモデル化と機械抽出の違いを同じ条件で比べる題材に向いています。


# Breezeレーンでの実測と命題フリーズ監査

BreezeのLeanパッケージはMathlibへ依存しておらず、手元のNixOS環境で既存のLean 4.35.0を `PATH` へ通して `lake build` を実行したところ11秒で18ジョブのビルドが終わりました。
ただし同梱の `scripts/preflight.sh` は `elan` コマンドの存在を必須として停止するため、Nix管理のLean 4を使う場合は `preflight.sh` を通さず直接 `lake build` と `breeze_check.py` を呼び出します。

Breezeの手順では元のCファイルを変更せず作業ディレクトリへ複製したうえで、まず `LHL` のwhile言語へ関数を翻訳し、非自明な変換をすべて `LEDGER.md` へ記録します。
`LEDGER.md` では各変換を `exact` 、 `over` 、 `under` 、 `divergent` の4つに分類します。

-   `exact` は対象定義域で実行結果とフォルトが元のコードと一致する対応
-   `over` は元のコードの全挙動とフォルトを含む過大近似で、反例が出たら実コード再現で確認する前提
-   `under` は一部経路や定義域だけを残し、証明の有効範囲をその部分集合に限定する過小近似
-   `divergent` は対応根拠が立っておらず、別の根拠なしに元のコードへ結論を持ち帰らない扱い

今回の `ngx_quic_parse_int` ではバッファ `buf` をグローバル配列、ポインタ `pos` と `end` を配列添字、 `*p >> 6` と `*p & 0x3f` を `0` 以上 `255` 以下のバイトに対する除算と剰余で表し、全7項目を `exact` として整理しました。
ループ内には `uint64_t` の上限 `2^64` 未満であることを確認する `ASSERT` も入れています。

続けてモデルと元のCコードが食い違っていないかを確かめるため、Breezeの `difftest` 規約に沿って差分テストを書きました。
元のソースの144行目から171行目をそのまま取り出し、 `nix shell nixpkgs#gcc` 内でASanとUBSanを有効にした `gcc -g -O0 -ftrapv -fsanitize=address,undefined -fno-sanitize-recover=all` でビルドしました。

テストではRFC 9000付録A.1のテストベクタ、1バイトから8バイトの境界値、非最短エンコード、空入力、切り詰め入力、 `pos > end` の計29ケースを比較しました。

```text
difftest ngx_quic_parse_int: 29 agreed, 0 disagreed, 0 failed to run, of 29 inputs (gcc -g -O0 -ftrapv -fsanitize=address,undefined -fno-sanitize-recover=all)
```

29件すべてが一致した段階で、証明に着手する前に `breeze_check.py --freeze Verify.lean` を実行して `import` から定義と命題までのSHA-256ハッシュを `LEDGER.md` へ固定します。
AIエージェントに証明ループを回させると、証明を通すために前提を勝手に強めたり事後条件を緩めたりする問題が起きやすいため、証明より先に命題ブロックをハッシュでロックする仕組みは実務でも取り入れやすい設計です。

命題を固定したうえで最弱事前条件のタクティク `wp_while` を動かし、バッファが書き換わらず `NULL` 返却時も `*out` が変わらないことと、境界外読み取りやオーバーフローが起きないことを証明しました。
成功時には結果がRFC 9000第16節のデコード値と一致し、 `0 <= *out < 2^62` が成り立つことも示しています。

Breezeが定める25回の上限に対してコンパイル14回で証明が完了し、別プロセスで監査する `breeze_check.py` を通したところ次の結果が返りました。

```text
breeze-check: PASS ngx_quic_parse_int_ok (wp proof)
```

`breeze_check.py` は独立プロセスで `Verify.lean` を再検査し、 `checkProgram` が通ること、許可された `LHL` モジュール以外を `import` していないこと、 `macro` や `IO` や `native_decide` などの禁止構文を使っていないこと、そして `LEDGER.md` のフリーズハッシュと一致することを一括で確認します。
もちろん、ここで証明したのは手書きの `LHL` モデルに対する性質であり、C実装との対応自体は `LEDGER.md` の整理と29件の差分テストで裏付けています。


# CertレーンでのCompCert機械抽出とSafeCの制約

次に同じ `ngx_quic_parse_int` をCertレーンの `proofcert` に掛けました。
CompCertというとOCamlやCoqのビルド環境を思い浮かべますが、公開版の `proofcert` は外部クレートに依存しないRust製エクスポータ `csyntax2sexp-rs` を既定にしており、OCamlもCoqもMathlibもなしで動きます。

NixOS環境で `nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#gcc` から `csyntax2sexp-rs` をリリースビルドしたところ20秒で2.7 MBのバイナリができました。
続けて `compcert-port` の71ジョブと `verifier` の239ジョブをLean 4.35.0でビルドすると1分17秒で完了し、初回ビルドは合計97秒かかりました。

キャッシュが温まったあとの増分ビルドは1秒から2秒で終わります。

無改変の `ngx_quic_parse_int` に最小の型定義と `int main(void)` ハーネスだけを添えたCファイルを作りました。
このCファイルを `csem-extract.sh` でLeanモジュールへ抽出すると、約2秒で29 KBのCompCert ASTモジュール `QuicParseIntSrc.lean` と `QuicParseIntProg.lean` が生成されました。

この抽出済みプログラムに対して `proofcert` の適格性検査 `VerifierWF.checkProgram` を実行したところ、無改変コードではちょうど1箇所だけが拒否されました。

```text
("VerifierWF:",
 [{ code := SafeCompCert.VerifierWF.ErrorCode.unorderedEffect,
    path := "defs.body",
    message := "function 473411757563320487290530940195863: in the operands of a binary operator, an effect is evaluated in unspecified order next to a scalar read (a variable read such as `x`); hoist the effect into a temporary (see docs/WF_USER_GUIDE.md, section `unorderedEffect`)" }])
("LocalStore:", true)
```

原因はループ内の `value = (value << 8) + *p++;` です。
Cでは二項演算子 `+` の左右オペランドの評価順序が未規定であり、 `VerifierWF` のR2規則は副作用を持つオペランド `*p++` の隣にスカラー読み取り `value` が並ぶ式を拒否します。

一方で右辺が定数の `value = *p++ & 0x3f;` や `while (--len)` 、符号なしキャスト `(size_t)(end - p) < (len - 1)` は書き換えなしでそのまま通りました。

Certレーンの規約に従い、 `safec/ngx_quic_parse_int.c` へ複製したうえで該当行だけを2行へ分け、理由を `C_MODIFICATIONS.md` へ記録しました。

```c
while (--len) {
    u_char b = *p++;
    value = (value << 8) + b;
}
```

再抽出すると `VerifierWF.checkProgram` は空リストを返し、 `LocalStore.checkProgram` も `true` になりました。
さらに `QuicParseIntCheck.lean` で `VerifierWF.Wf` と `LocalStore.checkProgram` を `decide +kernel` で通過させました。

CompCert `Csem` 上の実行検査 `Exec.checkMainReturns` も同じファイル内で同様に通り、 `main` が入力 `{0x7b, 0xbd}` を `15293` として正しく返して終了することを確かめています。

```lean
theorem wf_p : VerifierWF.Wf QuicParseIntSrc.firstUnused QuicParseInt.p := by
  decide +kernel

theorem local_store_p : LocalStore.checkProgram QuicParseInt.p = true := by
  decide +kernel

theorem main_returns_zero_csem :
    Exec.checkMainReturns Exec.noExt QuicParseInt.p 500
      (fun v => match v with | .Vint w => w == 0#32 | _ => false) = true := by
  decide +kernel
```

ビルドは1.2秒、Leanの独立カーネルリプレイ `lake env leanchecker` は1.7秒で終了し、 `csem-extract.sh` の再抽出比較もバイト単位で一致しました。

この記事を書いた時点で公開版の `init-cert-project.sh` が生成する `check.sh` はステップ3で `proofcert/verifier/tests/check_native_decide.py` を呼び出しますが、同ファイルがリポジトリへ同梱されていないため `check.sh` 全体はそこで止まります。
独立プロジェクトで全項目を検証する場合は、 `lake build` 、 `check_nosorry.py` 、 `#print axioms` 、 `lake env leanchecker` 、再抽出 `diff` を個別に実行して回避できます。


# BreezeとCertの実測比較と既存ツールとの使い分け

同じ `ngx_quic_parse_int` でBreezeとCertを並べると、2つのレーンの性格が数値でもはっきり分かれます。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<tbody>
<tr>
<td class="org-left">観点</td>
<td class="org-left">Breeze</td>
<td class="org-left">Cert</td>
</tr>

<tr>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
</tr>

<tr>
<td class="org-left">初回ビルド時間</td>
<td class="org-left">11秒</td>
<td class="org-left">97秒</td>
</tr>

<tr>
<td class="org-left">モデルの作り方</td>
<td class="org-left"><code>LHL</code> へ手書き翻訳</td>
<td class="org-left">Rustエクスポータで2秒機械抽出</td>
</tr>

<tr>
<td class="org-left">対象ソースの扱い</td>
<td class="org-left">完全に未改変</td>
<td class="org-left">SafeC規則に触れる1行を <code>safec/</code> へ分離</td>
</tr>

<tr>
<td class="org-left">検証対象</td>
<td class="org-left">手書きの <code>LHL</code> モデル</td>
<td class="org-left">抽出したCompCert 3.17の <code>Csem</code></td>
</tr>

<tr>
<td class="org-left">独立検査の所要時間</td>
<td class="org-left">数秒</td>
<td class="org-left">1.7秒</td>
</tr>
</tbody>
</table>

Breezeは任意言語の小さな関数を数分で調べる初動調査に向きます。

一方でポインタ演算や構造体が多いCコードを手書きで `LHL` へ写すと、翻訳漏れのリスクと工数が増えます。
そのため実在のCライブラリを厳密に追う場面では、Rust製エクスポータだけで機械抽出できるCertの方がモデル維持の負担が小さくなります。

![img](../../../../resources/public/img/fa9ab7-positioning.svg)

またこれまで [Goの在庫引き当て検証](/blog/2026/9087ca) や [k1LoW/detestの設計検証](/blog/2026/c973c6) で使ってきた仕組みと比べると、 `code-proof` は競合ではなく向きが逆の補完関係にあります。

-   新規に書く純粋ロジックはLean 4でモデルと定理を書き、 `leanassay` で定理の見逃しを監査してから `leanfran` で7言語の本番コードへ直接生成する
-   並行実行やリトライや障害を含む外側のシェルは `k1LoW/detest` のようなIn-Process DSTで実行順序を探索し、見つかった反例をLeanモデルへ戻す
-   すでに存在するCやC++やPythonのコードベースからバグを探したり修正の安全性を確かめたりするときに、 `code-proof` のBreezeやCertをオンデマンドで呼び出す

特に `leanassay` と `code-proof` 同梱の `muta-assist` はどちらも変異テストを使いますが、狙いが対称的です。
`leanassay` はLean関数側を変異させて定理の見逃しを見つけるのに対し、 `muta-assist` は入力となるシードプログラム側を変異させて翻訳器と参照コンパイラの食い違いを検出します。


# スキル本体を入れずに取り込める設計パターン

今回の実測を経て、 `code-proof` のスキル一式は常設せずローカルの `ghq` リポジトリから必要なときだけ呼び出すことにしました。
普段のLean検証ルールには次の3つの設計パターンを取り入れました。

1.  証明ループに入る前に `import` から定義と命題までをSHA-256ハッシュで固定し、完了後に別プロセスでハッシュ一致と禁止構文の不在を検査する仕組み
2.  手書きモデルで簡略化した演算や前提を `exact` 、 `over` 、 `under` 、 `divergent` の4分類で記録し、反例は未改変ビルドの再現が通るまで候補扱いに留める運用
3.  仕様の矛盾によって命題が空虚に成り立つのを防ぐため、無矛盾性の定理だけでなく前提を満たして呼び出しが返る具体例と入力範囲をカバーする例を検査手順に含める確認

手元にLean 4.35.0とGCCがあれば、Breezeは11秒、Certも初回97秒で動き始めます。
既存のCパーサや境界処理をAIエージェントと点検する場面で、まずBreezeで確認し、必要なC関数だけ `proofcert` へ進める流れは現実的な選択肢になります。

