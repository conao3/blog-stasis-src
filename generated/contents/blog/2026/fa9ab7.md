Title: nginxのQUIC整数パーサは全入力で正しかったのに、実バグ2件は呼び出し側にあった
Date: 2026-12-16 12:00
Updated: 2026-12-16 12:00
Draft: true
Tags: lean formal-verification c nginx quic code-proof differential-testing testing sanitizer rfc9000 ai-agent


Metaが2026年12月14日に公開した [code-proof](https://github.com/facebookresearch/code-proof) は、コーディングエージェントがLean 4でCコードなどのバグ検出や正しさの証明を行う形式検証スキルです。

このスキルを実在のCコードで試す題材として、nginxのQUIC可変長整数パーサ `ngx_quic_parse_int` を選びました。
仕様がRFC 9000で明文化されており、実装も28行と小さいためです。

code-proofで手書きモデルを検証するBreezeレーンをこの関数へ適用すると、すべての入力で境界外読み取りや桁あふれを起こさずRFC 9000どおりに復号できることを証明できます。
ところが同じCファイル `src/event/quic/ngx_event_quic_transport.c` の履歴を追うと、nginxは直近5週間で呼び出し側 `ngx_quic_parse_transport_param` に2件のRFC準拠修正を入れています。

どちらのバグもAddressSanitizerやUndefinedBehaviorSanitizerを付けて実行しても無反応のまま通過します。

この記事では修正前後の3リビジョンで28行の整数パーサ自体が1バイトも変わっていないことを確認します。
そのうえで修正内容を見せずにRFC 9000の原文から書き起こした命題で各版を検証し、呼び出し側の境界で何が検出でき何が外側に残るかを実測します。

<div class="github-card" data-repo="facebookresearch/code-proof"><a href="https://github.com/facebookresearch/code-proof"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>facebookresearch/<strong>code-proof</strong></span></span><span class="github-card-description">Agentic skill that find bugs in real code with Lean 4, and prove their absence in C</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/fa9ab7-overview.svg)


# 正しいと証明できた28行の整数パーサ

最初にnginxの [ngx\_quic\_parse\_int](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic_transport.c#L144-L171) を検証対象としました。
この関数は [RFC 9000第16節](https://datatracker.ietf.org/doc/html/rfc9000#section-16) の可変長整数を読み取る28行の部品です。

先頭バイトの上位2ビットから符号長を1、2、4、8バイトのいずれかに決めたあと、残り6ビットと後続バイトをビッグエンディアンで結合して62ビットの符号なし整数を返します。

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

code-proofのBreezeレーンでは、対象C関数をLean 4上の小さな手続き型言語LHLへ書き写し、64ビット符号なし整数の範囲をアサーションで挟んで事後条件から逆向きにたどり全入力の性質を証明します。

この28行に対するLHLモデルはRFC 9000第A.1節の代表入力や境界入力29件で実C実装と出力が全件一致しました。
証明は14回目のコンパイルで通り、独立監査スクリプト `breeze_check.py` から `PASS ngx_quic_parse_int_ok` を得ました。

修正前後の3リビジョン `46ee78a08` 、 `400586369` 、 `5bf4e6c24` では、 `ngx_quic_parse_int` の実装がSHA-256ハッシュまで完全一致しています。

成功時にこの関数が返すポインタは `pos + 符号長` であり、入力バッファ末尾の `end` と一致するとは限りません。
仕様上は `pos` から1個分の整数を読み進めた位置を返すだけで正しいため、全入力に対する証明はバグを含んだリビジョン上でもそのまま成り立ちます。


# 同じファイルで直された2件の呼び出し側バグ

同じファイルの下方にある `ngx_quic_parse_transport_params` と `ngx_quic_parse_transport_param` が、この `ngx_quic_parse_int` を呼び出しています。
これらはクライアントが送るQUICトランスポートパラメータ列を識別子、長さ、値の3つ組として順に読み出し、接続設定の構造体 `ngx_quic_tp_t` へ格納します。

この記事を書いた2026年12月16日時点で直近5週間の履歴を確認すると、nginxはこの呼び出し側へ2件のRFC準拠修正と1件の到達不能コード削除を入れています。
いずれもメモリ破壊を伴う脆弱性ではなく、規格の解釈やCの型幅に起因する論理バグに対処しています。

1件目は2026年11月11日のコミット [75f572494](https://github.com/nginx/nginx/commit/75f572494059d54aaeca2ca22114d5d0f4fde224) です。
外側のループは `ngx_quic_parse_int` で64ビットの `uint64_t id` を読み出していましたが、単一パラメータを解析する `ngx_quic_parse_transport_param` の仮引数は `uint16_t id` になっていました。

この型幅の差により65536以上の未知IDでは下位16ビットだけが残り、既知のパラメータIDと衝突していました。

```diff
 static ngx_int_t
-ngx_quic_parse_transport_param(u_char *p, u_char *end, uint16_t id,
+ngx_quic_parse_transport_param(u_char *p, u_char *end, uint64_t id,
     ngx_quic_tp_t *dst)
```

2件目は2026年12月1日のコミット [0dc51b3eb](https://github.com/nginx/nginx/commit/0dc51b3eb7b05a18ad7eea5863097b6e9cb9180f) です。
修正前は整数型のパラメータ値を `ngx_quic_parse_int` で読んだ直後に `p == NULL` だけを確認していました。

そのためパラメータ長が値本体の可変長整数より大きく、末尾に余分なバイトが残っていてもエラーにせずそのまま受理していました。

```diff
     case NGX_QUIC_TP_ACTIVE_CONNECTION_ID_LIMIT:

         p = ngx_quic_parse_int(p, end, &varint);
-        if (p == NULL) {
+        if (p != end) {
             return NGX_ERROR;
         }
         break;
```

さらに2026年12月14日のコミット [5bf4e6c24](https://github.com/nginx/nginx/commit/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17) では、nginxが外側ループの直後に置かれていた `if (p != end)` の検査を削除しました。
ループ内で残りバイト数とパラメータ長を比較しており、ループを抜けた時点で必ず `p == end` になって到達不能になると判断したためです。

2件のバグが具体的にどの入力で挙動を変えるかを見るため、3つのリビジョンから対象3関数を取り出し、GCCのAddressSanitizerとUndefinedBehaviorSanitizerおよび `-ftrapv` を有効にして同じ入力列を実行しました。

![img](../../../../resources/public/img/fa9ab7-bytes.svg)

代表的な4入力に対する3リビジョンの実測結果は以下のとおりです。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">入力</th>
<th scope="col" class="org-left">バイト列</th>
<th scope="col" class="org-left">46ee78a08</th>
<th scope="col" class="org-left">400586369</th>
<th scope="col" class="org-left">5bf4e6c24</th>
<th scope="col" class="org-left">ASanとUBSan</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">入力A</td>
<td class="org-left"><code>04 01 05</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left">無反応</td>
</tr>

<tr>
<td class="org-left">入力B</td>
<td class="org-left"><code>04 03 05 de ad</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left"><code>rc=-1</code></td>
<td class="org-left">無反応</td>
</tr>

<tr>
<td class="org-left">入力C</td>
<td class="org-left"><code>80 01 00 01 01 2a</code></td>
<td class="org-left"><code>rc=0</code>, <code>idle=42</code></td>
<td class="org-left"><code>rc=0</code>, <code>idle=0</code></td>
<td class="org-left"><code>rc=0</code>, <code>idle=0</code></td>
<td class="org-left">無反応</td>
</tr>

<tr>
<td class="org-left">入力E</td>
<td class="org-left"><code>80 01 00 0c 01 99</code></td>
<td class="org-left"><code>rc=-1</code></td>
<td class="org-left"><code>rc=0</code></td>
<td class="org-left"><code>rc=0</code></td>
<td class="org-left">無反応</td>
</tr>
</tbody>
</table>

入力Cは4バイト可変長整数で表現した未知の識別子 `0x10001` に長さ1と値42を付けたバイト列です。
[RFC 9000第7.4.2節](https://datatracker.ietf.org/doc/html/rfc9000#section-7.4.2) は未対応のトランスポートパラメータを無視するよう定めていますが、 `46ee78a08` では `uint16_t` への暗黙変換で `0x0001` に切り詰められ、 `max_idle_timeout` が42へ書き換わります。

未知の識別子 `0x1000c` に長さ1を付けた入力Eでは、長さ0を要求する `disable_active_migration` の `0x0c` と衝突して正常な未知パラメータがエラーになります。

入力Bは `initial_max_data` の長さを3バイトとしつつ、先頭1バイトに整数5を置き後ろに `de ad` の2バイトを付けたバイト列です。
`ngx_quic_parse_int` は先頭1バイトを読んで非NULLポインタを返すため、 `400586369` までは `rc=0` で受理され、 `5bf4e6c24` で初めて `rc=-1` で拒否されます。

境界入力や異常系を含めた全36入力を3リビジョンすべてで実行した合計108回でも、AddressSanitizerとUndefinedBehaviorSanitizerは1件も警告を出さず終了コード0で完走しました。


# RFC 9000の文面から先に命題を書いて修正前へ当てる

修正コミットを知ったあとでバグに合わせた命題を書けば反例が出るのは当然です。
そこで検証の境目を確かめるため、nginxのソースコードもコミット履歴も見せない独立したエージェントに [RFC 9000第7.4節](https://datatracker.ietf.org/doc/html/rfc9000#section-7.4) と [第18節](https://datatracker.ietf.org/doc/html/rfc9000#section-18) の原文および入出力の変数名だけを渡しました。

このエージェントが先に書き起こしたLean 4の命題をハッシュで固定しました。

まず整数パラメータ値に余剰バイトが続く入力Bについては、RFC 9000第7.4節と第18節に値フィールド内の末尾バイトを拒否する明示の1文がありません。

仕様を書いた担当は第18節の「長さフィールドは値フィールドのバイト長を表す」という定義と第18.2節の「整数パラメータは可変長整数符号化を使う」という記述のあいだに曖昧さがあると明記しました。
その判断にもとづき、値スライス全体をちょうど読み切る関数 `readVarintExact` を命題に採用しました。

省略時の既定値を誰が設定するかという関数境界のズレも現れました。
[RFC 9000第18.2節](https://datatracker.ietf.org/doc/html/rfc9000#section-18.2) はパラメータ省略時の既定値として `max_udp_payload_size` に65527、 `ack_delay_exponent` に3、 `max_ack_delay` に25、 `active_connection_id_limit` に2を定めています。

仕様担当はこの4値をそのままパーサの命題に含めており、最新版の `5bf4e6c24` でも反例が出ました。
すべて0で初期化した構造体から `ngx_quic_parse_transport_params` 単体を呼ぶと、空のバッファ `[]` に対して `max_udp_payload_size` が0のままになるためです。

実際のnginxを確認すると、既定値4件の設定は [ngx\_event\_quic.c](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic.c#L300-L304) と [ngx\_event\_quic\_ssl.c](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic_ssl.c#L284-L298) にある呼び出し元で行われ、パーサ本体は上書きだけを担っています。

命題には手を入れず、呼び出し元と同じ既定値4行だけをLHLの入口手続き `main` とCのテストドライバへ揃えました。
3リビジョンそれぞれのLHLモデルは36入力すべてで実C実装の戻り値と14個の構造体フィールドに完全一致しました。

その状態で同一の命題を3リビジョンへ当てた結果は以下のとおりです。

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
<th scope="col" class="org-left">対象</th>
<th scope="col" class="org-left">呼び出し元の既定値</th>
<th scope="col" class="org-left">Breeze判定</th>
<th scope="col" class="org-left">所要時間</th>
<th scope="col" class="org-left">証人または規模</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><code>5bf4e6c24</code> 単体</td>
<td class="org-left">なし</td>
<td class="org-left"><code>PASS boundary_5bf4e6c24_not_ok</code></td>
<td class="org-left">6.15秒</td>
<td class="org-left">空入力 <code>[]</code> で既定値未設定を検出</td>
</tr>

<tr>
<td class="org-left"><code>46ee78a08</code></td>
<td class="org-left">あり</td>
<td class="org-left"><code>PASS rev_46ee78a08_not_ok</code></td>
<td class="org-left">6.76秒</td>
<td class="org-left">入力C <code>80 01 00 01 01 2a</code> で <code>idle=42</code></td>
</tr>

<tr>
<td class="org-left"><code>400586369</code></td>
<td class="org-left">あり</td>
<td class="org-left"><code>PASS rev_400586369_not_ok</code></td>
<td class="org-left">6.52秒</td>
<td class="org-left">入力B <code>04 03 05 de ad</code> で <code>rc=0</code></td>
</tr>

<tr>
<td class="org-left"><code>5bf4e6c24</code></td>
<td class="org-left">あり</td>
<td class="org-left"><code>PASS rev_5bf4e6c24_ok</code></td>
<td class="org-left">20.44秒</td>
<td class="org-left">全入力証明、12回目のコンパイルで通過</td>
</tr>
</tbody>
</table>

修正前の2リビジョンはいずれも約6秒で反例付きの不成立定理が通り、その反例バイト列を未改変のnginx Cコードへ与えてもまったく同じ誤動作が再現しました。
もっとも `46ee78a08` のID切り詰めをBreezeで捕まえられたのは、手書きLHLモデルへ `uint16_t id` を `id % 65536` として忠実に書き起こしていたためです。

もしモデル化担当がCの仮引数型を見落として無制限整数のまま写していれば、反例は出ず誤った安心を得ていました。
手書きモデルを使うレーンでは、境界値を混ぜた実Cとの差分テストがモデル自身の写し落としを防ぐうえで欠かせません。


# 最新版で示せたことと外側に残るもの

最新版の `5bf4e6c24` では呼び出し側の2関数と下位の `ngx_quic_parse_int` を合わせた3関数全体に対して、固定したRFC 9000命題をすべての入力で満たす証明 `rev_5bf4e6c24_ok` が通りました。
単体のコンパイルは9.35秒、独立監査 `breeze_check.py` の再実行は20.44秒でした。

この証明の事後条件には、受理時にループ終了位置 `final_p` が入力長 `buf_len` と一致することも含まれています。
つまり `5bf4e6c24` がループ末尾の `if (p != end)` を削除した根拠である「ループが正常終了したときは必ず `p == end` になる」という性質を、すべての有限バイト列に対して確認できました。

全入力の証明が通っても、次の3点は検証の外側に残ります。

-   BreezeはLHL上の手書きモデルを証明するため、実Cとの一致は36入力と3リビジョンの組み合わせ108件の差分テストと64ビット環境前提の記録に支えられています。
-   `max_udp_payload_size < 1200` などの値域検査は後段の `ngx_quic_apply_transport_params` 側へ置かれており、RFC 9000第7.4節で推奨とされる重複パラメータの拒否もこのパーサの外側にあります。
-   付属の監査スクリプト `breeze_check.py` は `LEDGER.md` 内の最後の `frozen:` 行を採用するため、証明担当が `LEDGER.md` へ追記できる環境では初回ハッシュを別の不変な記録へ控えて照合する必要があります。

小さなパーサ関数を全入力で証明するだけでは、呼び出し側での型切り詰めや戻り値解釈の取り違えは防げません。
部品の証明に加えて呼び出し側へ仕様を広げ、手書きモデルの写し落としを差分テストで押さえ、規格と実装の責務分割を明示するところまで含めて初めて、サニタイザが検出しない論理バグを形式検証で捉えられます。

