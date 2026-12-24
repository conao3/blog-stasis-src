Title: Cloudflare WorkersのgRPCでUnary応答が固定長になると壊れる条件とTypeScriptクライアントのエラー
Date: 2026-12-24 15:35
Updated: 2026-12-24 15:35
Draft: true
Tags: cloudflare cloudflare-workers grpc grpc-web typescript connect-es nodejs http2 protobuf debugging
Summary: Cloudflare WorkersのgRPCでUnary応答を包み直すとトレーラーが本文に残る現象を4通りの返し方で切り分けました。固定Content-Lengthになる条件、TypeScriptクライアントで出るエラーの違い、ReadableStreamによる回避策をまとめます。


別記事の [Cloudflare WorkersのネイティブgRPCをフルTypeScriptで動かす](/blog/2026/5fe090) でWorkers無料プランのネイティブgRPCを試しました。
通常はエッジがgRPC-Webの本文末尾からステータスを取り出し、HTTP/2のトレーラーへ移します。

[公式ドキュメント](https://developers.cloudflare.com/workers/runtime-apis/grpc/#serve-grpc-requests) には、本文をバッファして固定長で返すとクライアントによっては `invalid envelope flags 128` が出ると書かれています。
ただ実際に試してみると、一度本文を読み込んでもサイズ未指定の `ReadableStream` で返せば成功しました。

ログ出力やヘッダ加工で応答を作り直したい場面は実務でもありますね。
本文の読み込みと固定長のどちらが分かれ目になるのか、TypeScriptクライアントでどんなエラーが出るのかを4通りの返し方で切り分けました。

![img](../../../../resources/public/img/b8dd0d-frame-leak.svg)


# 4通りの返し方で壊れる条件を切り分ける

同じ挨拶を返すUnaryメソッドで、本文の読み込みと固定長の有無を組み合わせた4通りを比べました。
名前にはどれも `Workers` を渡し、個人アカウントのWorkers無料プランで実測しています。

2026-12-24に `conao3.dev` で測定しました。
環境は `wrangler` 4.62.0とNode v24.22.3、シリアライズには `@bufbuild/protobuf` 2.11.0を使っています。

クライアントは `@connectrpc/connect` 2.4.2と `@connectrpc/connect-node` 2.4.2を使いました。
あわせて `@grpc/grpc-js` 1.14.7と `buf curl` 1.69.0も比べています。

HTTP/2のヘッダと本文は別の `node:http2` クライアントで記録しました。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">応答の返し方</th>
<th scope="col" class="org-left">結果</th>
<th scope="col" class="org-left">実際に返ったHTTP/2応答</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">ハンドラーの <code>Response</code> をそのまま返す</td>
<td class="org-left">成功</td>
<td class="org-left"><code>content-length</code> なし、本文22バイト、Trailersに <code>grpc-status: 0</code></td>
</tr>

<tr>
<td class="org-left"><code>arrayBuffer()</code> で読み、 <code>ArrayBuffer</code> のまま返す</td>
<td class="org-left">失敗</td>
<td class="org-left">自動で <code>content-length: 43</code> 、本文43バイト、Trailersなし</td>
</tr>

<tr>
<td class="org-left"><code>arrayBuffer()</code> 後に1チャンクの <code>ReadableStream</code> で返す</td>
<td class="org-left">成功</td>
<td class="org-left"><code>content-length</code> なし、本文22バイト、Trailersに <code>grpc-status: 0</code></td>
</tr>

<tr>
<td class="org-left"><code>FixedLengthStream</code> にパイプして返す</td>
<td class="org-left">失敗</td>
<td class="org-left"><code>content-length: 43</code> 、本文43バイト、Trailersなし</td>
</tr>
</tbody>
</table>

一度 `arrayBuffer()` で本文を読んでも、サイズ未指定の `ReadableStream` で包み直せば成功しました。

逆に本文をメモリにまとめて取り込まずに `FixedLengthStream` へ流すと失敗しました。
`headers.delete("content-length")` で消しても `content-length: 43` が付き、トレーラーが本文に残りました。

[WorkersのResponse仕様](https://developers.cloudflare.com/workers/runtime-apis/response/#set-the-content-length-header) の通り、ランタイムは本文の種類から `Content-Length` を決めます。
`ArrayBuffer` や文字列から `new Response(...)` を作り直すと固定長になります。
実測ではこのときにトレーラー変換が止まりました。

回避策として、基本はハンドラーの `Response` をそのまま返すのが確実です。

ログ出力や検査で本文を読むときも、サイズ未指定の `ReadableStream` で包み直せばエッジによるトレーラー変換がそのまま動きます。


# 同じ43バイトの応答で3つのクライアントが返したエラー

成功時の本文はヘッダ込みで22バイトだけです。
失敗時はその後ろに、非圧縮トレーラーを示す `0x80` が1バイト、長さ `16` が4バイト、 `grpc-status: 0\r\n` が16バイト残ります。

合計は43バイトです。
このときHTTP/2 Trailersは空になります。
末尾の21バイトは通常のgRPCフレームと同じく5バイトのヘッダを持つ構造なので、クライアントごとに止まる段階とエラー文言が違いました。

公式例の `buf curl --protocol grpc` は2個目のフレームを読み取ったあと、Protobufの解析前にフラグ `0x80` を弾きます。
使った `buf curl` に含まれる `connect-go` v1.19.2の [protocol\_grpc.go](https://github.com/connectrpc/connect-go/blob/v1.19.2/protocol_grpc.go#L609-L623) で拒否され、 `invalid envelope flags 128` になります。

一方 `@connectrpc/connect-node` は、フレームを読む [envelope.ts](https://github.com/connectrpc/connect-es/blob/v2.4.2/packages/connect/src/protocol/envelope.ts#L238-L255) で圧縮ビットしか見ていません。
呼び出し元の [transport.ts](https://github.com/connectrpc/connect-es/blob/v2.4.2/packages/connect/src/protocol-grpc/transport.ts#L124-L140) でも終了フラグを指定せずにフレームをパーサーへ渡しています。

そのため続く16バイトをProtobufとして読もうとして、先頭の `'g'` で失敗します。

`'g'` の文字コードは `0x67` で、 `0x67 >>> 3` がフィールド番号 `12` 、 `0x67 & 7` が未定義のwire type `7` になります。
その結果 `[internal] parse binary: illegal tag: field no 12 wire type 7` で落ちます。

`@grpc/grpc-js` ではHTTP/2 Trailersに `grpc-status` が届かないままストリームが閉じます。
そのため `code=13 Received RST_STREAM with code 0 (Call ended without gRPC status)` になります。

上の2つのエラーに当たったら、固定の `Content-Length` が付いていないか確認すると切り分けが速いと思います。

一見すると無関係に見えるProtobufのタグエラーや `RST_STREAM` が、実は末尾に残った `0x80` のフレームが原因だったのが面白かったですね。
同じエラーを踏んだときの助けになれば嬉しいです。

