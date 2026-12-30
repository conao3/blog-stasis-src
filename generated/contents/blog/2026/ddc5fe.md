Title: leanbolt: Typed Lean 4 Web APIs with OpenAPI 3.1 and Docs
Date: 2026-12-22 10:56
Updated: 2026-12-29 12:57
Lang: en
Original: /blog/2026/caac34
Tags: lean fastapi pydantic json json-schema openapi http web-framework validation release lean-leanbolt lean-leandantic lean-leanassay testing macro
Summary: leanbolt builds Lean 4 Web APIs with FastAPI-style attributes: argument names and types drive input validation, 422 errors, OpenAPI 3.1, and docs pages.


Lean 4 ships with `Std.Http` in its standard library, so you can start an HTTP server without an external framework.
Building an ordinary Web API on raw `Std.Http` still means hand-writing path extraction, query parsing, JSON validation, 422 error formatting, and OpenAPI definitions, which makes code and spec drift apart.

I built leanbolt on top of my Pydantic-style validation library [leandantic](/blog/2026/d53f99) so you can write Lean 4 Web APIs with FastAPI-style decorators.
Annotate a plain Lean function with `@[get "/items/{id}"]` and register it in `routes%`, and leanbolt maps argument names and types to path, query, and JSON body inputs at compile time.
Input validation and `/openapi.json` come from the same signature and models, so you skip maintaining a separate spec.

For a full-stack Lean 4 server framework, [theoriclabs/leanapi](https://github.com/theoriclabs/leanapi) already covers authentication, databases, and middleware.
leanbolt keeps a smaller footprint: it depends only on leandantic under Apache-2.0 and focuses on turning plain Lean functions and models into typed JSON APIs with standard OpenAPI 3.1 output.

<div class="github-card" data-repo="conao3/lean-leanbolt"><a href="https://github.com/conao3/lean-leanbolt"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-leanbolt</strong></span></span><span class="github-card-description">Typed HTTP handlers and OpenAPI for Lean 4</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/ddc5fe-signature-map.svg)


# Try the Demo

The repository includes an in-memory inventory API server.
With Nix installed, you can launch it in one command without cloning the repository.

```sh
nix run github:conao3/lean-leanbolt/v0.1.0
```

On a machine with Lean 4.35.0, Lake, and a C compiler, `lake exe leanbolt-demo` runs the same server from a checkout.
It prints its port on the first line and listens on `127.0.0.1` port 8000 by default.

Send a few requests to create an item, read it back, filter by query string, and inspect the generated OpenAPI document.

```sh
curl -i --json '{"name":"green tea"}' http://127.0.0.1:8000/items
curl http://127.0.0.1:8000/items/1
curl 'http://127.0.0.1:8000/items?q=tea'
curl http://127.0.0.1:8000/openapi.json
```

Passing `--json` to `curl` sets `Content-Type` to `application/json` for you.
The first `POST` omits `quantity`, so leanbolt fills in the default of 1 and returns 201.

```http
HTTP/1.1 201 Created
Content-Type: application/json
Date: Tue, 22 Dec 2026 15:56:46 +0000
Server: LeanHTTP/1.1
Content-Length: 40

{"id":1,"name":"green tea","quantity":1}
```

Next, send a payload that breaks two field constraints at once: an empty name and a quantity of 0.

```sh
curl -i --json '{"name":"","quantity":0}' http://127.0.0.1:8000/items
```

leanbolt skips the handler and returns a 422 response with both errors in one array.
Seeing all input failures in a single round trip saves a lot of guesswork.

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

leanbolt uses strict decoding for JSON bodies, so a string number like `{"name":"tea","quantity":"2"}` returns a 422 with `nat_type`.

Opening `/openapi.json` shows the same model constraints and defaults inside an OpenAPI 3.1.0 schema.
An excerpt of `POST /items` looks like this.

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


## Three Built-in Documentation UIs

Alongside `/openapi.json`, leanbolt serves Swagger UI at `/docs`, ReDoc at `/redoc`, and Scalar at `/scalar` out of the box.
Because these pages load from the same origin, you can send test requests right from your browser.

![img](../../../../resources/public/img/caac34-scalar.png)

The `docs` field on `App` controls which pages to expose, so `docs := [.scalar "/api-docs"]` serves only Scalar at a custom path.
You can pass a custom HTML renderer with `Docs.custom`, move the JSON spec with `openapiPath`, or turn off all UI pages with `docs := []`.

The three built-in pages load version-pinned scripts with SRI hashes from jsDelivr, which requires internet access in the browser.
For offline setups, `Docs.custom` lets you serve a local page instead.


# Plain Lean Functions as Handlers

The inventory demo fits in about 50 lines of `Main.lean`.
You declare request and response types with leandantic's `model` syntax, then attach HTTP attributes to regular Lean functions.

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

Attributes attach HTTP method and path metadata without registering routes on import.
Put shared state like `store` as the first parameter of each handler, and pass it once to `routes%`.

That explicit registration lets you build a read-only server from the same functions with `routes% store [findItem, listItems]`.
Each handler stays a plain Lean function with no `Path` or `Body` wrapper boilerplate, so unit tests can call `findItem store 1` without HTTP glue.

Inside `create`, constructing `id` passes a proof that `items.size + 1` is positive to satisfy the `ge := 1` constraint.
Handlers return either `IO α` or `ApiM α`, and `ApiM` lets you return 400, 403, 404, or 409 with calls like `throw (.notFound "Item not found")`.


## Using Validation Proofs Inside Handlers

Field constraints in leandantic store a value and its proof inside a Lean `Subtype`.
Consider an endpoint that computes how many boxes you need for a given item count and box capacity.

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

A request with `perBox` set to 0 gets a 422 before `pack` runs.
Inside `pack`, `body.perBox.property` carries the proof that `perBox` is at least 1, so Lean accepts the proof that `boxes` is at least 1 with no extra runtime check.

Cross-field rules in leandantic's `where` clause also return 422 on invalid requests.
Those rules stay outside the structure type itself, so the handler receives a value without a `where` proof attached.

For that same reason, handler code can still construct a value that violates a `where` clause.
leanbolt runs strict decoding on every outgoing response and turns invalid values or uncaught IO exceptions into a 500 response that hides internal error messages.


# Argument Inference and Compile-Time Errors

After applying the shared-state argument, `routes%` binds the remaining parameters in four steps.

-   Keep explicit wrappers (`Path`, `Query`, `Header`, `Body`) as written
-   Bind an argument whose name matches a `{id}` path placeholder as `Path`
-   Bind a scalar, `Option` of a scalar, or `List` of scalars as `Query` using the argument name
-   Bind a leandantic model as the JSON `Body`

Supported scalar types are `String`, `Nat`, `Int`, and `Bool`.
Mismatched path names, duplicate bodies, or bodies on `GET` and `DELETE` fail to compile at `routes%`.

Renaming the `id` parameter of `@[get "/items/{id}"]` to `itemId` triggers that check right away.

```lean
@[get "/items/{id}"]
def findItem (itemId : Nat) : IO Nat := pure itemId

def badRoutes : List Route := routes% [findItem]
```

Lean stops compilation with this error.

```text
error: Missing path argument 'id' for /items/{id}
```

Catching typos before starting the server is a big relief.

Query parameters use the Lean argument name as the public query key.
To rename an internal variable without changing the wire key, mix in an explicit wrapper like `(keyword : Query "q" String)`.

For dynamic route construction or codebases that prefer plain values over attributes, leanbolt also provides `get`, `post`, `put`, `patch`, and `delete` functions.


# Where Checks Run

leanbolt splits checks across five stages.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Stage</th>
<th scope="col" class="org-left">What leanbolt checks</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Compile time <code>routes%</code></td>
<td class="org-left">Missing path arguments, duplicate bodies, bodies on <code>GET</code> or <code>DELETE</code>, missing attributes</td>
</tr>

<tr>
<td class="org-left">Startup <code>App.compile</code></td>
<td class="org-left">Route conflicts, reserved paths and headers, duplicate input names</td>
</tr>

<tr>
<td class="org-left">Runtime request</td>
<td class="org-left">Collects path, query, header, and body errors into one 422 response</td>
</tr>

<tr>
<td class="org-left">Runtime response</td>
<td class="org-left">Turns <code>where</code> violations and uncaught IO exceptions into a generic 500</td>
</tr>

<tr>
<td class="org-left">Types leandantic</td>
<td class="org-left">Stores field constraints such as <code>ge</code> and <code>minLength</code> in <code>Subtype</code></td>
</tr>
</tbody>
</table>

`App.compile` checks route conflicts and reserved paths before binding a socket.
The returned `CompiledApp` exposes `.openapi` and `.handle`, so you can unit-test routing and validation in memory without opening a port.

Lean 4 proofs cover two narrow properties.
First, `exceedsLimit` enforces the 1 MiB body limit with the same verdict no matter how stream chunks split, and [leanassay](/blog/2026/12ea38) confirmed that all 6 mutated versions of that function break the theorems.

Second, router sorting preserves every route entry and places paths with all literal segments ahead of capture paths of the same length.
Actual request dispatch and JSON parsing sit outside the proofs and rely on unit tests and live HTTP checks.


# Comparison with Existing Lean 4 Frameworks

Comparing leanbolt with `v0.8.2` of [theoriclabs/leanapi](https://github.com/theoriclabs/leanapi) shows two distinct goals.
Starting in `v0.8.0`, leanapi made `LeanApi.Core` and `app%` its canonical path and deprecated both `api!` and hand-written OpenAPI serving.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Aspect</th>
<th scope="col" class="org-left">theoriclabs/leanapi v0.8.2</th>
<th scope="col" class="org-left">leanbolt</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Lean version and deps</td>
<td class="org-left">Lean 4.36.0, 3 packages and OpenSSL 3</td>
<td class="org-left">Lean 4.35.0, leandantic only</td>
</tr>

<tr>
<td class="org-left">License</td>
<td class="org-left">BSL 1.1, conditional production use, MIT after 4 years</td>
<td class="org-left">Apache-2.0</td>
</tr>

<tr>
<td class="org-left">Spec and OpenAPI</td>
<td class="org-left">Hand-written OpenAPI 3.1 deprecated, canonical <code>/api/manifest</code></td>
<td class="org-left">Auto OpenAPI 3.1.0 plus Swagger UI, ReDoc, and Scalar</td>
</tr>

<tr>
<td class="org-left">Route conflict check</td>
<td class="org-left">Compile time</td>
<td class="org-left">Startup in <code>App.compile</code></td>
</tr>

<tr>
<td class="org-left">Scope and proofs</td>
<td class="org-left">Auth, DB, SSE, extensive property theorems</td>
<td class="org-left">Lightweight JSON APIs, 2 theorems</td>
</tr>
</tbody>
</table>

In the MIT-licensed space, [ecyrbe/leanio](https://github.com/ecyrbe/leanio) builds Axum-style extractors, middleware, and streaming on `Std.Http.Server`.
[JoshuaPurtell/lithe](https://github.com/JoshuaPurtell/lithe) provides routing, middleware, and hand-written OpenAPI 3.0.3 serving.

Each library fits a different job: pick leanapi for full-stack auth and databases, leanio for streaming and middleware, or leanbolt when you want small JSON APIs backed by leandantic models and automatic OpenAPI 3.1.

leanbolt targets local tools and small JSON APIs, so it leaves out `Authorization` header access and CORS.
See the [README](https://github.com/conao3/lean-leanbolt/blob/v0.1.0/README.md#operational-limits) for the full list of current limits.


# Installation and Wrapping Up

leanbolt targets Lean 4.35.0 under Apache-2.0.
With leandantic as its sole external dependency, add the block below to `lakefile.toml`.

```toml
[[require]]
name = "leanbolt"
git = "https://github.com/conao3/lean-leanbolt"
rev = "v0.1.0"
```

Annotating ordinary Lean functions and getting request validation, 422 errors, OpenAPI 3.1, and three docs UIs from one definition feels great in practice.
Passing leandantic's constraint proofs into handler arithmetic is also a nice reminder of what makes Lean 4 fun to build with.

Run the demo server to try `/openapi.json`, `/scalar`, and the 422 error output yourself.
You can browse the full source at [conao3/lean-leanbolt](https://github.com/conao3/lean-leanbolt).

