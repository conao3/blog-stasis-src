Title: Lean 4の関数の引数名と型から入力検証とOpenAPI 3.1を生成するWeb APIライブラリleanboltを作った
Date: 2026-12-22 10:56
Updated: 2026-12-29 12:57
Tags: lean fastapi pydantic json json-schema openapi http web-framework validation release lean-leanbolt lean-leandantic lean-leanassay testing macro
Summary: Lean 4でFastAPI風にWeb APIを書けるライブラリleanboltを紹介。関数の引数名と型から入力検証とOpenAPI 3.1を生成し、Swagger UI、ReDoc、Scalarも自動で開けます。


Lean 4の標準ライブラリには `Std.Http` が入っているので、外部フレームワークなしでもHTTPサーバー自体は立てられます。
ただ、普段のWeb APIを書こうとすると、パスやクエリの取得、JSON検証、422エラーの整形、OpenAPIの記述まで毎回手で組むことになり、実装と仕様がすぐ食い違ってしまいます。

そこで以前作ったPydantic風の検証ライブラリ [leandantic](/blog/2026/f2f2df) の上に、FastAPIのようなデコレータでWeb APIを書けるleanboltを作りました。
通常のLean関数に `@[get "/items/{id}"]` のような属性を付けて `routes%` で登録すると、引数名と型からパスやクエリやJSON本文の対応をコンパイル時に決めます。
入力検証と `/openapi.json` が同じ定義から出るので、仕様を別に書かずに済んで便利です。

すでにLean 4向けの本格的なサーバーフレームワークとしては [theoriclabs/leanapi](https://github.com/theoriclabs/leanapi) があります。
あちらは認証やDB連携やミドルウェアまで揃えた構成になっています。

一方でleanboltは外部依存をleandanticだけに絞り、普通の関数とモデルからJSON APIと標準のOpenAPI 3.1を手軽に出す用途にしています。

<div class="github-card" data-repo="conao3/lean-leanbolt"><a href="https://github.com/conao3/lean-leanbolt"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-leanbolt</strong></span></span><span class="github-card-description">Typed HTTP handlers and OpenAPI for Lean 4</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/caac34-signature-map.svg)


# デモを動かして試す

リポジトリにはメモリ上で品目を管理するデモサーバーを同梱しています。
Nixがあればクローンなしで1コマンドから起動できるので、ちょっと試したいときもすぐ動かせます。

```sh
nix run github:conao3/lean-leanbolt/v0.1.0
```

Lean 4.35.0とLakeとCコンパイラが入っている環境なら、 `lake exe leanbolt-demo` でも動きます。
起動すると1行目にポート番号が表示され、既定では `127.0.0.1` の8000番で待ち受けます。

まずは品目を登録して取得し、自動生成されたOpenAPI文書も引いてみます。

```sh
curl -i --json '{"name":"green tea"}' http://127.0.0.1:8000/items
curl http://127.0.0.1:8000/items/1
curl 'http://127.0.0.1:8000/items?q=tea'
curl http://127.0.0.1:8000/openapi.json
```

`curl` でJSONを送るときは `--json` を使うと `Content-Type` に `application/json` が付くので楽ですね。
初回の登録では `quantity` を省略していますが、既定値の1が補われて201が返ります。

```http
HTTP/1.1 201 Created
Content-Type: application/json
Date: Tue, 22 Dec 2026 15:56:46 +0000
Server: LeanHTTP/1.1
Content-Length: 40

{"id":1,"name":"green tea","quantity":1}
```

次に、名前が空で数量が0という2つの制約に違反するJSONを送ってみます。

```sh
curl -i --json '{"name":"","quantity":0}' http://127.0.0.1:8000/items
```

ハンドラは呼ばれず、2か所の不備をまとめた422が返ります。
エラーを1回で全部見られるのは助かりますね。

```json
{
  "detail": [
    {
      "code": "string_too_short",
      "loc": ["body", "name"],
      "msg": "String should have at least 1 character"
    },
    {
      "code": "greater_than_equal",
      "loc": ["body", "quantity"],
      "msg": "Input should be greater than or equal to 1"
    }
  ]
}
```

leanboltのJSON本文は常に厳格にデコードするので、 `{"name":"tea","quantity":"2"}` のような文字列の数値は `nat_type` の422になります。

`/openapi.json` を開くと、モデルの制約や既定値がそのままOpenAPI 3.1.0のスキーマへ反映されているのが分かります。
`POST /items` の周辺を抜粋すると次の形になります。

```json
{
  "requestBody": {
    "content": {
      "application/json": {
        "schema": {
          "additionalProperties": false,
          "properties": {
            "name": { "minLength": 1, "type": "string" },
            "quantity": { "default": 1, "minimum": 1, "type": "integer" }
          },
          "required": ["name"],
          "title": "NewItem",
          "type": "object"
        }
      }
    },
    "required": true
  }
}
```


## 3種類のドキュメント画面も自動で開ける

既定では `/openapi.json` に加えて、 `/docs` でSwagger UI、 `/redoc` でReDoc、 `/scalar` でScalarがそのまま開けます。
同じオリジンから配信されるので、ブラウザ上からリクエストを直接試せるのが良いですね。

![img](../../../../resources/public/img/caac34-scalar.png)

どのUIを出すかは `App` の `docs` で選べて、 `docs := [.scalar "/api-docs"]` のように1種類だけ別のパスへ置くこともできます。
独自のHTMLを返したいときは `Docs.custom` を使えて、 `openapiPath` でJSONのパスを変えたり `docs := []` で画面を止めたりできます。

組み込みの3画面はバージョンとSRIハッシュを固定したスクリプトをjsDelivrから読み込むので、表示にはインターネット接続が必要です。
オフラインで使いたい場合は `Docs.custom` でローカルの配信ページへ差し替えられます。


# 普通のLean関数をハンドラにする

デモサーバーの本体は `Main.lean` に約50行で収まっています。
最初にleandanticの `model` 宣言で入出力の型を書き、ハンドラ関数へ属性を付けます。

```lean
import Leanbolt
open Leanbolt
open scoped Leandantic.Syntax

model NewItem (strict := true, extra := .forbid) where
  name : String (minLength := 1)
  quantity : Nat (ge := 1) := 1

model Item (strict := true, extra := .forbid) where
  id : Nat (ge := 1)
  name : String (minLength := 1)
  quantity : Nat (ge := 1)

abbrev Store := Std.Mutex (Array Item)

@[post "/items" 201]
def create (store : Store) (body : NewItem) : IO Item :=
  store.atomically do
    let items ← getThe (Array Item)
    let item : Item := ⟨⟨items.size + 1, by exact Nat.succ_pos _⟩, body.name, body.quantity⟩
    set (items.push item)
    return item

@[get "/items/{id}"]
def findItem (store : Store) (id : Nat) : ApiM Item := do
  let items ← store.atomically (getThe (Array Item))
  let some item := items.find? (·.id.val == id) | throw (.notFound "Item not found")
  return item

@[get "/items"]
def listItems (store : Store) (q : Option String) : IO (List Item) := do
  let items ← store.atomically (getThe (Array Item))
  return items.toList.filter fun item => q.all fun s => item.name.val.contains s

def app (store : Store) : App := {
  title := "Inventory"
  routes := routes% store [create, findItem, listItems]
}
```

属性は関数にHTTPメソッドとパスをメモするだけで、モジュールをimportしただけでルートが増えることはありません。
`store` のような共有状態は各ハンドラの先頭引数にして、 `routes%` へ1回渡します。

この形にしておくと、同じ関数群から読み取り専用のアプリを `routes% store [findItem, listItems]` だけで別に組めます。
ハンドラも `Path` や `Body` で包まれていない普通のLean関数なので、単体テストから `findItem store 1` と直接呼べて便利です。

`create` の中で `id` を作るときは、1以上の制約に合わせて配列の要素数に1を足した値が正である証明を渡しています。
戻り値には `IO α` と `ApiM α` の両方を使えて、 `ApiM` なら `throw (.notFound "Item not found")` のように400や403や404や409を返せます。


## 検証済みの制約証明をハンドラ内の計算に使う

leandanticのフィールド制約はLeanの `Subtype` として値と証明を組で持ちます。
この仕組みがハンドラの中で活きる例として、商品の個数と1箱あたりの入り数から必要箱数を計算するエンドポイントを書いてみます。

```lean
model PackRequest (strict := true, extra := .forbid) where
  total : Nat (ge := 1)
  perBox : Nat (ge := 1)

model PackPlan (strict := true, extra := .forbid) where
  boxes : Nat (ge := 1)

@[post "/pack"]
def pack (body : PackRequest) : IO PackPlan :=
  let total : Nat := body.total.val
  let perBox : Nat := body.perBox.val
  have h₁ : 1 ≤ total := body.total.property
  have h₂ : 1 ≤ perBox := body.perBox.property
  pure { boxes := ⟨(total + perBox - 1) / perBox, Nat.div_pos (by omega) (by omega)⟩ }
```

`perBox` が0のJSONはハンドラへ届く前に422で弾かれます。
ハンドラ内では `body.perBox.property` が1以上の証明を持つので、箱数が1以上であることを実行時に調べ直さずに型へ載せられます。

leandanticの `where` 節で書く複数フィールド間の条件は、リクエストではフィールド制約と同じく422で弾かれます。
ただ、この条件は構造体の型には入らないので、ハンドラが受け取る値に証明は付きません。

同じ理由で、 `where` に反する値をハンドラの中で作ることもできてしまいます。
そこでleanboltはレスポンスを返す直前にも厳格デコードで検証し、反する値や未捕捉のIO例外は内部のエラー文字列を隠した500にします。


# 引数名と型からの推論とコンパイル時エラー

`routes%` は共有状態の引数を適用したあとの残りの引数を、次の順番でHTTP入力へ割り当てます。

-   明示ラッパの `Path` や `Query` や `Header` や `Body` が付いていればそのまま使う
-   引数名がパス内の `{id}` のようなプレースホルダと合えば `Path` にする
-   スカラー型かその `Option` か `List` なら、引数名をキーにした `Query` にする
-   leandanticのモデル型ならJSONの `Body` にする

スカラー型は `String` と `Nat` と `Int` と `Bool` に対応しています。
引数名とパスの食い違いや本文の重複、 `GET` や `DELETE` に本文を置いた場合は、 `routes%` の位置でコンパイルエラーになります。

例えば `@[get "/items/{id}"]` の引数をうっかり `itemId` に変えてコンパイルしてみます。

```lean
@[get "/items/{id}"]
def findItem (itemId : Nat) : IO Nat := pure itemId

def badRoutes : List Route := routes% [findItem]
```

すると実行前に次のエラーで止まります。
書き間違いをコンパイル時に見つけてくれるのは安心ですね。

```text
error: Missing path argument 'id' for /items/{id}
```

一方でクエリパラメータは引数名がそのまま公開APIのキーになります。
内部の変数名だけ変えたいときは、 `(keyword : Query "q" String)` のように明示ラッパを混ぜて書けます。

パスを動的に組み立てたい場面や属性を使いたくない場面向けに、値としてルートを作る `get` や `post` といった関数も用意しています。


# どこで何を検査するか

leanboltではどこで何を検出するかが段階ごとに分かれています。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">どこで</th>
<th scope="col" class="org-left">検出する内容</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">コンパイル時 <code>routes%</code></td>
<td class="org-left">パス引数の不足、本文の重複、 <code>GET</code> や <code>DELETE</code> の本文、属性がない関数</td>
</tr>

<tr>
<td class="org-left">起動時 <code>App.compile</code></td>
<td class="org-left">ルートの衝突、予約パスや予約ヘッダー、同じ名前の入力</td>
</tr>

<tr>
<td class="org-left">実行時のリクエスト</td>
<td class="org-left">パス、クエリ、ヘッダー、本文の不備を1つの422へまとめる</td>
</tr>

<tr>
<td class="org-left">実行時のレスポンス</td>
<td class="org-left"><code>where</code> に反する値や未捕捉のIO例外を、中身を隠した500にする</td>
</tr>

<tr>
<td class="org-left">型 leandantic</td>
<td class="org-left"><code>ge</code> や <code>minLength</code> などのフィールド制約を <code>Subtype</code> に持つ</td>
</tr>
</tbody>
</table>

複数ルートどうしの衝突や予約パスは `App.compile` が起動前に検査します。
`App.compile` が返す `CompiledApp` には `.openapi` と `.handle` が備わっているので、ソケットを開かずにルーティングと検証の単体テストを書けるのも助かるところだと思います。

Lean 4で証明しているのは2点だけです。
1つは1 MiBの本文上限を調べる `exceedsLimit` が、チャンクを分けて数えても結果が変わらないことです。
実装をわざと壊した6通りがどれもこの定理に引っかかることを [leanassay](/blog/2026/586347) で確認しています。

もう1つはルータの並び替えがエントリを増減させず、同じ長さのパスなら全セグメント固定のものを変数入りより前に置くことです。
実際のルーティングの振り分けやJSONのパースは証明の外にあるので、テストと実HTTPの検証で確認しています。


# 先行ライブラリとの違い

先行するLean 4のWebフレームワークである [theoriclabs/leanapi](https://github.com/theoriclabs/leanapi) の `v0.8.2` と比べると、役割の違いがはっきり見えます。
leanapiは `v0.8.0` から `LeanApi.Core` と `app%` を正規の書き方にしており、以前の `api!` と手書きのOpenAPI配信は非推奨になっています。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">観点</th>
<th scope="col" class="org-left">theoriclabs/leanapi v0.8.2</th>
<th scope="col" class="org-left">leanbolt</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">対象Leanと依存</td>
<td class="org-left">Lean 4.36.0、3パッケージとOpenSSL 3</td>
<td class="org-left">Lean 4.35.0、leandanticのみ</td>
</tr>

<tr>
<td class="org-left">ライセンス</td>
<td class="org-left">BSL 1.1、条件付きで本番利用可、4年後にMIT</td>
<td class="org-left">Apache-2.0</td>
</tr>

<tr>
<td class="org-left">仕様とOpenAPI</td>
<td class="org-left">OpenAPI 3.1は手書きで非推奨、正規は <code>/api/manifest</code></td>
<td class="org-left">OpenAPI 3.1.0とSwagger UIやReDocやScalarを自動配信</td>
</tr>

<tr>
<td class="org-left">ルート衝突の検出</td>
<td class="org-left">コンパイル時</td>
<td class="org-left"><code>App.compile</code> の起動時</td>
</tr>

<tr>
<td class="org-left">機能と証明</td>
<td class="org-left">認証、DB、SSE、多数のプロパティ定理</td>
<td class="org-left">軽量JSON API特化、定理は2点のみ</td>
</tr>
</tbody>
</table>

ほかにも `Std.Http.Server` の上にAxum風のextractorやミドルウェア、ストリーミングを載せたMITライセンスの [ecyrbe/leanio](https://github.com/ecyrbe/leanio) があります。
またルーティングとミドルウェア、手書きOpenAPI 3.0.3配信を備えた [JoshuaPurtell/lithe](https://github.com/JoshuaPurtell/lithe) もあります。

どれも方向性が違うので、認証やDBまで一式ほしいならleanapi、ストリーミングやミドルウェア中心ならleanioが向いています。
leandanticモデルと自動OpenAPI 3.1で小さなJSON APIを書きたいなら、leanboltが合うと思います。

なお今のleanboltはローカルツールや小規模JSON API向けに割り切っていて、認証ヘッダーの読み取りやCORSには対応していません。
未対応の機能や細かな制限は [README](https://github.com/conao3/lean-leanbolt/blob/v0.1.0/README.md#operational-limits) にまとめています。


# 導入とおわりに

対象はLean 4.35.0で、ライセンスはApache-2.0です。
外部パッケージへの依存はleandanticだけなので、 `lakefile.toml` に以下を足せば使い始められます。

```toml
[[require]]
name = "leanbolt"
git = "https://github.com/conao3/lean-leanbolt"
rev = "v0.1.0"
```

普段のLean関数に属性を付けるだけで入力検証と422エラーとOpenAPI 3.1まで揃うのは、書いていて気持ちが良いですね。
leandanticで作った制約の証明をそのままハンドラの中の計算へ渡せるのもLean 4ならではの面白さだと思います。

気になったらまずはデモサーバーを動かして `/openapi.json` や422応答を試してみてください。
コード全体は [conao3/lean-leanbolt](https://github.com/conao3/lean-leanbolt) に置いています。

