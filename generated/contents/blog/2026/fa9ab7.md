Title: Metaのcode-proofで修正前nginxのQUICパーサを検証し、既知の修正済みバグ2件を再検出した
Date: 2026-12-15 23:30
Updated: 2026-12-15 23:30
Tags: lean formal-verification c nginx quic code-proof differential-testing testing sanitizer rfc9000 ai-agent
Summary: MetaのLean 4形式検証スキルcode-proofを修正前nginxのQUICパーサで検証。RFC 9000の仕様から既知の修正済みCパーサバグ2件をAIエージェントが再検出できるか3リビジョンで実測しました。


Metaが2026年12月14日に公開した [code-proof](https://github.com/facebookresearch/code-proof) は、コーディングエージェントがLean 4を使ってCコードのバグ検出や正しさの証明を行う形式検証スキルです。
この記事ではAddressSanitizerやUndefinedBehaviorSanitizerでは検出できない実在の論理バグを、AIエージェントがRFCの原文とcode-proofだけで見つけられるかを検証します。

実験の題材はnginxのQUICトランスポートパラメータ解析コード `src/event/quic/ngx_event_quic_transport.c` です。

このファイルでは下位の可変長整数パーサ `ngx_quic_parse_int` の28行が全入力で正しいと証明できます。
しかし2026年12月16日時点で直近5週間に直されたバグ2件は、いずれもその戻り値を受け取る呼び出し側 `ngx_quic_parse_transport_param` にありました。

修正内容もコミット履歴も与えられていない独立エージェントがRFC 9000の原文だけから命題を書き起こし、その命題で修正前後の3リビジョンへcode-proofを適用しました。
その結果、下位28行の証明だけでは2件とも見逃すのに対し、呼び出し側まで検証対象を広げると2件のバグをそれぞれ約6秒で反例として検出でき、最新版では全入力の証明まで通りました。

同時に、手書きモデルへの翻訳漏れや呼び出し元との既定値設定の責務分割など、形式検証の外側に残る境界も実測で明らかになりました。

<div class="github-card" data-repo="facebookresearch/code-proof"><a href="https://github.com/facebookresearch/code-proof"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>facebookresearch/<strong>code-proof</strong></span></span><span class="github-card-description">Agentic skill that find bugs in real code with Lean 4, and prove their absence in C</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/fa9ab7-overview.svg)


# 実験の題材となるnginxのバグ2件と不変の28行

題材とした `src/event/quic/ngx_event_quic_transport.c` には、クライアントが送るQUICトランスポートパラメータ列を解析する3つの関数が並んでいます。

外側の `ngx_quic_parse_transport_params` が識別子、長さ、値の3つ組をループで切り出し、単一パラメータを処理する `ngx_quic_parse_transport_param` へ渡します。
双方の関数が下位の [ngx\_quic\_parse\_int](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic_transport.c#L144-L171) を呼んで可変長整数を読み取ります。

このうち下位の `ngx_quic_parse_int` は [RFC 9000第16節](https://datatracker.ietf.org/doc/html/rfc9000#section-16) の可変長整数を復号する28行の関数です。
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

この関数は成功時に `pos + 符号長` の位置を返すため、後ろに未読バイトが残っていても `end` と一致しない非NULLポインタを返します。
直近5週間の修正前後を通じてこの28行は1行も変わっておらず、SHA-256ハッシュまで完全一致しています。

問題が起きていたのは、その戻り値を受け取る呼び出し側の `ngx_quic_parse_transport_param` です。
nginxは2件のRFC準拠修正と1件の不要チェック削除を入れており、2件のバグ修正はいずれもメモリ破壊を伴う脆弱性ではなく規格の解釈やCの型幅に起因する論理バグに対処しています。

1件目は2026年11月11日のコミット [75f572494](https://github.com/nginx/nginx/commit/75f572494059d54aaeca2ca22114d5d0f4fde224) です。
外側のループは `ngx_quic_parse_int` で64ビットの `uint64_t id` を読み出していましたが、 `ngx_quic_parse_transport_param` の仮引数は16ビットの `uint16_t id` になっていました。

この型幅の差により65536以上の未知IDでは下位16ビットだけが残り、既知のパラメータIDと衝突していました。

```diff
 static ngx_int_t
-ngx_quic_parse_transport_param(u_char *p, u_char *end, uint16_t id,
+ngx_quic_parse_transport_param(u_char *p, u_char *end, uint64_t id,
     ngx_quic_tp_t *dst)
```

2件目は2026年12月1日のコミット [0dc51b3eb](https://github.com/nginx/nginx/commit/0dc51b3eb7b05a18ad7eea5863097b6e9cb9180f) です。
修正前は整数型のパラメータ値を `ngx_quic_parse_int` で読んだ直後に `p == NULL` だけを確認していました。

この確認だけではパラメータ長が値本体より大きく、末尾に余分なバイトが残っていてもエラーにせず受理していました。

```diff
     case NGX_QUIC_TP_ACTIVE_CONNECTION_ID_LIMIT:

         p = ngx_quic_parse_int(p, end, &varint);
-        if (p == NULL) {
+        if (p != end) {
             return NGX_ERROR;
         }
         break;
```

この2件に加えてnginxは2026年12月14日のコミット [5bf4e6c24](https://github.com/nginx/nginx/commit/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17) で、外側ループの直後に置かれていた `if (p != end)` の検査を削除しました。
ループ内で残りバイト数とパラメータ長を比較しており、ループ終了時は必ず `p == end` になってこの検査へ到達しないためです。

2件の修正で挙動がどう変わるかを確かめるため、1件目の修正直前の `46ee78a08` 、1件目だけ直った `400586369` 、2件の修正と検査削除を含む最新の `5bf4e6c24` の3リビジョンから対象3関数を取り出しました。
メモリ破壊を検出するAddressSanitizer、未定義動作を検出するUndefinedBehaviorSanitizer、符号付き整数の桁あふれを止める `-ftrapv` を有効にしてビルドし、同じ入力列を実行しました。

![img](../../../../resources/public/img/fa9ab7-bytes.svg)

以下の表では戻り値 `rc` の `0` が受理、 `-1` がエラーを表し、 `max_data` は `initial_max_data` 、 `idle` は `max_idle_timeout` の格納結果を示します。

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
<th scope="col" class="org-left">46ee78a08 修正前</th>
<th scope="col" class="org-left">400586369 1件目後</th>
<th scope="col" class="org-left">5bf4e6c24 最新版</th>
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
<td class="org-left">警告なし</td>
</tr>

<tr>
<td class="org-left">入力B</td>
<td class="org-left"><code>04 03 05 de ad</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left"><code>rc=0</code>, <code>max_data=5</code></td>
<td class="org-left"><code>rc=-1</code></td>
<td class="org-left">警告なし</td>
</tr>

<tr>
<td class="org-left">入力C</td>
<td class="org-left"><code>80 01 00 01 01 2a</code></td>
<td class="org-left"><code>rc=0</code>, <code>idle=42</code></td>
<td class="org-left"><code>rc=0</code>, <code>idle=0</code></td>
<td class="org-left"><code>rc=0</code>, <code>idle=0</code></td>
<td class="org-left">警告なし</td>
</tr>

<tr>
<td class="org-left">入力D</td>
<td class="org-left"><code>80 01 00 0c 01 99</code></td>
<td class="org-left"><code>rc=-1</code></td>
<td class="org-left"><code>rc=0</code></td>
<td class="org-left"><code>rc=0</code></td>
<td class="org-left">警告なし</td>
</tr>
</tbody>
</table>

入力Cは4バイト可変長整数で表現した未知の識別子 `0x10001` に長さ1と値42を付けたバイト列です。
[RFC 9000第7.4.2節](https://datatracker.ietf.org/doc/html/rfc9000#section-7.4.2) は未対応のトランスポートパラメータを無視するよう定めていますが、 `46ee78a08` では `uint16_t` への暗黙変換で `0x0001` に切り詰められ、 `max_idle_timeout` が42へ書き換わります。

未知の識別子 `0x1000c` に長さ1を付けた入力Dでは、長さ0を要求する `disable_active_migration` の `0x0c` と衝突して正常な未知パラメータがエラーになります。

入力Bは `initial_max_data` の長さを3バイトとしつつ、先頭1バイトに整数5を置き後ろに `de ad` の2バイトを付けたバイト列です。
`ngx_quic_parse_int` が先頭1バイトを読んで非NULLポインタを返すため、 `400586369` までは `rc=0` で受理され、 `5bf4e6c24` で初めて `rc=-1` で拒否されます。

境界入力や異常系を含めた全36入力を3リビジョンすべてで実行した合計108回でも、AddressSanitizerとUndefinedBehaviorSanitizerは1件も警告を出さず終了コード0で完走しました。


# 検証の設計とRFC 9000からの仕様書き起こし

この3リビジョンに対してcode-proofのBreezeモードで検証を設計しました。
Breezeモードは対象のC関数をLean 4上の小さな検証用言語LHLへ書き写し、実Cとの差分テストでモデルの一致を確認したうえで、命題をハッシュ固定してからLean 4で反例の発見または全入力の証明を行います。

証明の完了後は途中で命題を緩めたり `sorry` を混ぜたりしていないかを別プロセスで検査する付属スクリプト `breeze_check.py` を通します。

まず比較のため下位28行の `ngx_quic_parse_int` 単体にBreezeモードを適用したところ、RFC 9000第A.1節の代表入力や境界入力29件で実C実装と出力が全件一致しました。
続く14回目のコンパイルで「64ビット符号なし整数からあふれずRFC 9000第16節どおりに復号できる」という全入力証明が完了し、 `breeze_check.py` も通過しました。

しかしこの28行はバグのあるリビジョンでも1行も変わっていないため、部品単体の証明だけでは呼び出し側のバグ2件を一切検出できません。
そこで検証対象を呼び出し側の `ngx_quic_parse_transport_param` と `ngx_quic_parse_transport_params` を含む3関数全体へ広げました。

修正コミットを知ったあとでバグに合わせた命題を書けば、当然ながら反例が出ます。

公正な条件で検証するため、nginxのソースコードもコミット履歴も見せない独立エージェントへ [RFC 9000第7.4節](https://datatracker.ietf.org/doc/html/rfc9000#section-7.4) と [第18節](https://datatracker.ietf.org/doc/html/rfc9000#section-18) の原文および入出力の変数名だけを渡しました。
独立エージェントは先にLean 4の命題を書き起こし、検証ではその命題をハッシュで固定しました。

この仕様書き起こしの段階で、RFCの文面と実装のあいだにある2つの論点が現れました。
1つ目は入力Bの扱いで、RFC 9000第7.4節と第18節には値フィールド内の末尾バイトを拒否する明示の1文がありません。

独立エージェントは第18節の「長さフィールドは値フィールドのバイト長を表す」という定義と第18.2節の「整数パラメータは可変長整数符号化を使う」という記述のあいだに曖昧さがあるとメモへ残しました。
そのうえでパラメータ値として渡されたバイト列を1個の可変長整数でちょうど読み切る条件を命題へ入れました。

2つ目は省略時の既定値を誰が設定するかという関数境界のズレです。
[RFC 9000第18.2節](https://datatracker.ietf.org/doc/html/rfc9000#section-18.2) はパラメータ省略時の既定値として `max_udp_payload_size` に65527、 `ack_delay_exponent` に3、 `max_ack_delay` に25、 `active_connection_id_limit` に2を定めています。

独立エージェントはこの4値をそのままパーサの命題に含めました。
そのためすべて0で初期化した構造体から `ngx_quic_parse_transport_params` 単体を呼ぶと、最新版の `5bf4e6c24` でも空の入力 `[]` に対して `max_udp_payload_size` が0のままになり反例が出ました。

実際のnginxでは [ngx\_event\_quic.c](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic.c#L300-L304) と [ngx\_event\_quic\_ssl.c](https://github.com/nginx/nginx/blob/5bf4e6c248d29a0bc523eb9e15b256c2c7f1ab17/src/event/quic/ngx_event_quic_ssl.c#L284-L298) にある呼び出し元が既定値4件を設定しており、パーサ本体は上書きだけを担っています。

そこで固定済みの命題には手を入れず、検証時に最初に呼ばれる関数とCのテストプログラムの両方へ呼び出し元と同じ既定値4行だけを補いました。
この状態で3リビジョンそれぞれのLHLモデルを実行すると、36入力すべてで実C実装の戻り値と14個の構造体フィールドに完全一致しました。


# 3リビジョンへの実測結果

固定した同一のRFC 9000命題を3リビジョンへ適用し、 `breeze_check.py` で独立監査した結果は以下のとおりです。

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
<th scope="col" class="org-left">Breezeの結果</th>
<th scope="col" class="org-left">所要時間</th>
<th scope="col" class="org-left">検出した反例または証明内容</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><code>5bf4e6c24</code> 単体</td>
<td class="org-left">なし</td>
<td class="org-left">反例を検出</td>
<td class="org-left">6.15秒</td>
<td class="org-left">空入力 <code>[]</code> で既定値未設定を検出</td>
</tr>

<tr>
<td class="org-left"><code>46ee78a08</code> 修正前</td>
<td class="org-left">あり</td>
<td class="org-left">反例を検出</td>
<td class="org-left">6.76秒</td>
<td class="org-left">入力C <code>80 01 00 01 01 2a</code> で <code>idle=42</code></td>
</tr>

<tr>
<td class="org-left"><code>400586369</code> 1件目後</td>
<td class="org-left">あり</td>
<td class="org-left">反例を検出</td>
<td class="org-left">6.52秒</td>
<td class="org-left">入力B <code>04 03 05 de ad</code> で <code>rc=0</code></td>
</tr>

<tr>
<td class="org-left"><code>5bf4e6c24</code> 最新版</td>
<td class="org-left">あり</td>
<td class="org-left">全入力を証明</td>
<td class="org-left">20.44秒</td>
<td class="org-left">全入力で成立、12回目のコンパイルで通過</td>
</tr>
</tbody>
</table>

修正前の `46ee78a08` と `400586369` ではいずれも約6秒で仕様違反を示す反例が確定しました。
反例として得られた入力Cと入力Bのバイト列を未改変のnginx Cコードへ与えると、まったく同じ誤動作が再現しました。

最新版の `5bf4e6c24` では呼び出し側の2関数と下位の `ngx_quic_parse_int` を合わせた3関数全体に対して、固定したRFC 9000命題をすべての入力で満たす証明が通りました。
12回目のコンパイルで証明が完了し、単体のコンパイルは9.35秒、独立監査 `breeze_check.py` の再実行は20.44秒でした。

この証明の事後条件には、受理時にループ終了後のポインタ位置が必ずバッファ末尾と一致することも含まれています。
つまりnginxが `5bf4e6c24` でループ末尾の `if (p != end)` を削除した根拠である「ループが正常終了したときは必ず `p == end` になる」という性質も、すべての有限バイト列に対して確認できました。


# 実測から見えた限界と証明の外側に残るもの

今回の実験では修正前2リビジョンのバグ検出と最新版の全入力証明に成功しましたが、実務で使ううえで証明の外側に残る境界も3点確認できました。

1点目は手書きモデルへの翻訳漏れです。
実際に手書きLHLモデルでは `uint16_t id` を `id % 65536` として忠実に書き起こしていたため、 `46ee78a08` のID切り詰めをBreezeで捕まえられました。

もしモデル化の段階でCの仮引数型を見落として無制限整数のまま写していれば、反例は出ず誤った安心を得ていました。
BreezeはLHL上の手書きモデルを証明するため、実Cとの一致は36入力と3リビジョンの組み合わせ108件の差分テストおよび64ビット環境前提の記録に支えられています。

2点目は関数境界の外にあるRFC要件です。
`max_udp_payload_size < 1200` などの値域検査は後段の `ngx_quic_apply_transport_params` 側へ置かれており、RFC 9000第7.4節で推奨とされる重複パラメータの拒否もこのパーサの外側にあります。

3点目はハッシュ固定の運用境界です。
付属の監査スクリプト `breeze_check.py` は前提条件を記録する `LEDGER.md` 末尾のハッシュ行を検証に使います。

証明を進める側が同じファイルへ追記できる環境では、最初に固定したハッシュを別の不変な記録へ控えて照合する必要があります。

今回のnginxでは下位の `ngx_quic_parse_int` の28行に問題はなく、呼び出し側での型切り詰めと戻り値解釈のズレにバグが集まっていました。
RFC 9000の原文から書いた命題を呼び出し側へ広げて反例を実Cコードへ当ててみたことで、code-proofで拾える範囲と差分テストや責務確認に委ねる境目が手元で確かめられました。

同じMetaの形式化プロジェクトであるatlas-leanで、CPythonのPowerSortのレビューから32ビットシフトの未定義動作が見つかった事例は [CPythonのPowerSort修正とMeta atlas-leanの記事](/blog/2026/eb246d) に書いています。

