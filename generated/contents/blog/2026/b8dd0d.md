Title: Cloudflare WorkersのgRPCでUnary応答が固定長になると壊れる条件とTypeScriptクライアントのエラー
Date: 2026-12-24 15:35
Updated: 2026-12-25 16:00
Draft: true
Tags: cloudflare cloudflare-workers grpc grpc-web typescript connect-es nodejs http2 protobuf debugging
Summary: Cloudflare WorkersのgRPCでUnary応答が固定長になると壊れる条件を実測しました。ReadableStreamでの回避策、TypeScriptクライアントのエラー原因、node:http2での切り分け手順をまとめます。


Cloudflare WorkersでConnect-ESの `Response` を包み直すと、ネイティブgRPCが突然壊れます。
しかもTypeScriptクライアントでは、 [公式ドキュメント](https://developers.cloudflare.com/workers/runtime-apis/grpc/#serve-grpc-requests) に載る `invalid envelope flags 128` が出ません。

代わりにProtobufのタグエラーや `RST_STREAM` が返ります。
別記事の [Cloudflare WorkersのネイティブgRPCをフルTypeScriptで動かす](/blog/2026/5fe090) の構成を使い、壊れる条件と回避策を実測してみました。

![img](../../../../resources/public/img/b8dd0d-frame-leak.svg)


# 壊れるコードとReadableStreamによる回避策

通常はエッジがgRPC-Webの本文末尾からトレーラーを取り出し、HTTP/2のTrailersへ移します。
ところが `arrayBuffer()` で本文を読み、 `new Response(buf, ...)` で返すと変換が止まります。

ログ出力や検査のために、こんなコードを書く場面はよくありますよね。

```ts
const res = await handler(request);

// NG: ArrayBufferからResponseを作り直すと固定長になり、トレーラー変換が止まる
const buf = await res.arrayBuffer();
return new Response(buf, { status: res.status, headers: res.headers });
```

元のヘッダをそのまま渡しても、ランタイムが自動で `content-length: 43` を付けます。
その結果、トレーラーがHTTP/2のTrailersへ移らず本文に残りました。

そこで一度メモリへ読んだあと、サイズ未指定の `ReadableStream` に包み直してみました。

```ts
const res = await handler(request);

// OK: 1チャンクのReadableStreamにしてcontent-lengthを外す
const buf = new Uint8Array(await res.arrayBuffer());
const headers = new Headers(res.headers);
headers.delete("content-length");

const stream = new ReadableStream<Uint8Array>({
  start(controller) {
    controller.enqueue(buf);
    controller.close();
  },
});

return new Response(stream, { status: res.status, headers });
```

こちらは問題なく成功しました。
基本はハンドラーの `Response` をそのまま返すべきですが、本文を読みたいときはこの形で回避できます。

メモリへの読み込みと固定長のどちらが原因か確かめるため、Unaryメソッドで4通りを比べました。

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
<th scope="col" class="org-left">返ったHTTP/2応答</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">ハンドラーの <code>Response</code> をそのまま返す</td>
<td class="org-left">成功</td>
<td class="org-left"><code>content-length</code> なし、本文22B、Trailersあり</td>
</tr>

<tr>
<td class="org-left"><code>arrayBuffer()</code> を <code>new Response</code> で返す</td>
<td class="org-left">失敗</td>
<td class="org-left"><code>content-length: 43</code> 、本文43B、Trailersなし</td>
</tr>

<tr>
<td class="org-left"><code>arrayBuffer()</code> 後に1チャンクの <code>ReadableStream</code></td>
<td class="org-left">成功</td>
<td class="org-left"><code>content-length</code> なし、本文22B、Trailersあり</td>
</tr>

<tr>
<td class="org-left"><code>FixedLengthStream(43)</code> に流して返す</td>
<td class="org-left">失敗</td>
<td class="org-left"><code>content-length: 43</code> 、本文43B、Trailersなし</td>
</tr>
</tbody>
</table>

決め手になったのが4つ目の `FixedLengthStream` です。
本文をメモリへ溜めずストリームのまま流しても、長さを固定しただけで失敗しました。

```ts
const res = await handler(request);

// NG: ストリームのまま流してもFixedLengthStreamは固定長になり失敗する
const { readable, writable } = new FixedLengthStream(43);
if (res.body) {
  void res.body.pipeTo(writable);
} else {
  void writable.close();
}

const headers = new Headers(res.headers);
headers.delete("content-length");
return new Response(readable, { status: res.status, headers });
```

`headers.delete("content-length")` を呼んでも `content-length: 43` が付きました。
[WorkersのResponse仕様](https://developers.cloudflare.com/workers/runtime-apis/response/#set-the-content-length-header) の通り、ランタイムは `ArrayBuffer` や文字列、 `FixedLengthStream` から `Content-Length` を自動で補います。

今回のUnary応答では、バッファリングそのものではなく固定長になるかどうかが原因でした。

今回の実測は2026-12-24に `conao3.dev` のWorkers無料プランで `Workers` を渡したUnary応答で行いました。
環境は `wrangler` 4.62.0、Node v24.22.3、 `@connectrpc/connect` 2.4.2、 `@connectrpc/connect-node` 2.4.2、 `@bufbuild/protobuf` 2.11.0、 `@grpc/grpc-js` 1.14.7、 `buf curl` 1.69.0です。


# 同じ43バイトの応答で3つのクライアントが出すエラー

失敗時の応答はどのクライアントでも同じ43バイトです。
それでも3つのクライアントでそれぞれ違うエラーが出ました。

```text
buf curl --protocol grpc:
protocol error: invalid envelope flags 128

@connectrpc/connect-node:
[internal] parse binary: illegal tag: field no 12 wire type 7

@grpc/grpc-js:
code=13 Received RST_STREAM with code 0 (Call ended without gRPC status)
```

なぜエラーが違うのかは、43バイトの内訳を見ると分かります。
成功時の本文は、先頭 `0x00` の1バイト、長さ4バイト、メッセージ17バイトの計22バイトです。

失敗時はその後ろに `0x80` の1バイト、長さ `16` の4バイト、 `grpc-status: 0\r\n` の16バイトが残り計43バイトになります。
このときHTTP/2のTrailersは空です。

末尾の21バイトも5バイトヘッダを持つフレーム構造なので、クライアントごとに引っかかる場所が違います。

`buf curl --protocol grpc` は2個目のフレームでProtobuf解析前にフラグ `0x80` を弾きます。
同梱の `connect-go` v1.19.2の [protocol\_grpc.go](https://github.com/connectrpc/connect-go/blob/v1.19.2/protocol_grpc.go#L609-L623) が拒否するため、 `invalid envelope flags 128` になります。

一方 `@connectrpc/connect-node` は、 [envelope.ts](https://github.com/connectrpc/connect-es/blob/v2.4.2/packages/connect/src/protocol/envelope.ts#L238-L255) で圧縮ビットしか見ていません。
呼び出し元の [transport.ts](https://github.com/connectrpc/connect-es/blob/v2.4.2/packages/connect/src/protocol-grpc/transport.ts#L124-L140) でも終了フラグを指定せずパーサーへ渡しています。

そのため `grpc-status: 0\r\n` を2個目のProtobufメッセージとして読み始めます。
先頭 `'g'` は `0x67` で、 `0x67 >>> 3 = 12` がフィールド番号、 `0x67 & 7 = 7` が未定義のwire typeです。

こうして `[internal] parse binary: illegal tag: field no 12 wire type 7` で失敗します。
謎のフィールド番号12とwire type 7は、実は `'g'` の1バイトだったのですね。

`@grpc/grpc-js` はTrailersに `grpc-status` が届かないままストリームが閉じます。
その結果 `code=13 Received RST_STREAM with code 0 (Call ended without gRPC status)` になります。


# 手元で同じ現象かを切り分ける

上のエラーに当たったら、 `node:http2` で生のヘッダとTrailersを見るとすぐ切り分けられます。
実測で使った確認コードから、判定に必要な部分だけを抜き出しました。

```ts
import http2 from "node:http2";

const baseUrl = "https://your-worker.example.com";
const path = "/hello.Greeter/SayHello";
const payload = Buffer.from([0x0a, 0x07, ...Buffer.from("Workers")]);
const frame = Buffer.alloc(5 + payload.length);
frame[0] = 0x00;
frame.writeUInt32BE(payload.length, 1);
payload.copy(frame, 5);

const session = http2.connect(baseUrl);
const req = session.request({
  ":method": "POST",
  ":path": path,
  "content-type": "application/grpc+proto",
  te: "trailers",
});

let headers: Record<string, unknown> = {};
let trailers: Record<string, unknown> = {};
const chunks: Buffer[] = [];

req.on("response", (h) => { headers = { ...h }; });
req.on("data", (chunk: Buffer) => { chunks.push(Buffer.from(chunk)); });
req.on("trailers", (t) => { trailers = { ...t }; });
req.on("end", () => {
  const body = Buffer.concat(chunks);
  console.log({
    status: headers[":status"],
    contentLength: headers["content-length"] ?? "none",
    trailers,
    bodyBytes: body.length,
  });
  session.close();
});

req.end(frame);
```

`contentLength` に数値が入り、 `trailers` が `{}` なら今回の現象です。
正常なら `contentLength` は `none` で、 `trailers` に `grpc-status` が入ります。

当てはまれば、Workerやミドルウェアで `arrayBuffer()` や文字列、 `FixedLengthStream` から `Response` を作り直していないか確認すると速いと思います。
元の `Response` をそのまま返すか、サイズ未指定の `ReadableStream` へ包み直せば解消します。

無関係に見えるProtobufのタグエラーや `RST_STREAM` も、元をたどると末尾に残った `0x80` フレームが原因でした。
実際にフレームを追ってみると、クライアントごとの挙動の違いがはっきり見えてきますね。
同じエラーを踏んだときの助けになれば嬉しいです。

