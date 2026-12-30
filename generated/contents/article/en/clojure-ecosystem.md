Title: A Map of My Clojure Ecosystem Work with Lean 4 and Rust
Updated: 2026-12-29 12:57
Lang: en
Original: /article/clojure-ecosystem
Summary: Map of Clojure ecosystem tools built with Lean 4 and Rust, covering clantic, cljsound, Grafir, cljember, leanclove, and upstream Clojure core bug reports.


This page maps out the problems I want to solve in the Clojure ecosystem, the open-source projects I have published, and my bug reports to Clojure core.
The goal is to keep Clojure's dynamic feel and existing Malli assets intact while reducing runtime errors using Lean 4 formal verification and fast Rust tools.

Each tool and investigation has its own blog post, but reading them one by one makes them look like isolated experiments.
This page puts everything from the runtime layer to the application layer in one place and stays updated as new tools and posts appear.

The dependency graph across all my open-source repositories is on the [portfolio OSS map](/en/portfolio/), and my upstream reports are listed on the [external OSS contributions page](/en/contributions/).

<div class="canvas-map-embed" data-map="clojure-ecosystem"></div>


# Problem and approach

Clojure lets you work directly with immutable maps and vectors, write concise code, and test ideas quickly in the REPL.

As a codebase grows, or as AI agents generate code and queries dynamically, bugs that syntax checks miss become harder to ignore.
Problems tend to show up in four areas.

-   Typos in closed map keys and explicit `nil` values passed to `:or` destructuring defaults produce no clj-kondo warnings and fail at runtime with a NullPointerException.
-   At HTTP and JSON boundaries, wiring up type coercion, default values, and extra-key stripping over and over becomes repetitive.
-   In GraphQL resolver layers, it is hard to see which SQL queries will run and where authorization checks might be missing before running the query.
-   In `clojure.core` itself, edge-case bugs remain in areas that ordinary unit tests rarely exercise.

I write only the error-prone core logic in Lean 4, prove its properties there, and ship tools that plug directly into existing Clojure code and Malli schemas without requiring heavy type annotations.

A custom compiler translates the proved functions into Clojure or Rust.
Users get the benefits without installing Lean 4.


# 1. Verifying the Clojure runtime and standard library


## Verifying Clojure core and upstream bug reports

At the runtime layer, I check the behavior of Clojure itself and its standard library `clojure.core`.
The target is Clojure 1.12.7.

I checked integer and bit operations in the Java implementation and `gvec.clj` with Lean 4's `bv_decide`, and ran differential tests against persistent data structures and Java interop.
That work surfaced bugs including non-termination when calling `reduce` on a dropped `vector-of` of 65505 or more elements, along with issues in `reduce-kv` and functional interface adapters.

Among the filed tickets, `CLJ-2994`, `CLJ-2996`, and `CLJ-2997` are fixed in Clojure 1.13.0-alpha12.
`CLJ-2995` on HAMT `HashCollisionNode.without` was closed as a duplicate of `CLJ-1372` because equal keys are expected to share the same `hash`, while `CLJ-3004`, `CLJ-3006`, and `CLJ-3007` remain open.

Full reproduction steps and verification details are in [my post on checking Clojure's core with Lean and differential testing](/blog/2026/e4f733).

I also ran Guava's collection conformance test suite `guava-testlib` against Clojure collections.
That testing caught missing and duplicated elements in persistent vector parallel `Stream` splits via `spliterator`, which I reported as [CLJ-3009](https://clojure.atlassian.net/browse/CLJ-3009).

The test harness and reproduction details are in [Guava Collection Tests Catch a Clojure Vector Stream Bug](/blog/2026/2d73c1).


## Math specs and Lean 4 definitions for clojure.core

To document standard library behavior concisely, I published [a Clojure core cheat sheet in math notation](/blog/2026/315a71).
Every example in the table is executed and verified against Clojure itself.

On the Lean 4 side, I maintain [conao3/lean-leanclove](https://github.com/conao3/lean-leanclove).
It defines functions from `clojure.core` along with string, set, and transducer functions in Lean 4, each paired with reusable theorems about their properties.


# 2. Runtime validation and static type checking around Malli

Runtime input validation and static checking inside the codebase share Malli schemas, which are already widely adopted in Clojure.


## clantic

[conao3/clojure-clantic](https://github.com/conao3/clojure-clantic) is a Clojure library for runtime input validation.
You write plain Clojure maps directly as schemas.

A single `c/validate` call handles type coercion, default values, extra-key removal, and cross-field validation.

Any schema converts back to a standard Malli vector with `c/->malli`, so it works cleanly with existing Malli tools like `malli.json-schema` and Reitit.


## cljsound

[conao3/rust-cljsound](https://github.com/conao3/rust-cljsound) is a static type checker for Clojure codebases.
Its type-checking core is proved sound in Lean 4.

It ships as a native Rust binary and LSP server that runs in milliseconds without a JVM.
It reads `:malli/schema` metadata and `m/=>` schemas directly across namespaces.

Tested against 124 unannotated files from real Clojure OSS repositories, it emitted zero false warnings, confirming that unannotated code stays free of noise.

It also provides SARIF output for GitHub Code Scanning and a GitHub Action.
Usage examples and benchmark numbers are in [the clantic and cljsound post](/blog/2026/771955).

I also built a prototype that pairs `cljsound` with TypeScript 7.1 Content Mappers to run `tsc --noEmit` and editor go-to-definition directly on `.clj` files.
The setup and results are in [TypeScript 7.1 Content Mappers and cljsound for Clojure](/blog/2026/491a1a).


# 3. Practical libraries with verified cores

[conao3/clojure-grafir](https://github.com/conao3/clojure-grafir) is a GraphQL engine for JVM Clojure built around a verified core.

Before running a query, `grafir/explain` returns the execution plan as EDN data, so you can inspect the generated SQL and authorization checks in unit tests and PR diffs without starting a database.

The error-prone authorization checks and result assembly logic are written and proved in Lean 4, then compiled to Clojure.

Design details and query plans are in [the Grafir post](/blog/2026/05b32a).


# 4. Shared verification and code generation foundation


## leanfran

[conao3/lean-leanfran](https://github.com/conao3/lean-leanfran) is a bidirectional compiler that translates proved Lean 4 functions into Clojure, Rust, and other languages.
It also works in the opposite direction, translating host-language functions into Lean 4 so their properties can be proved.

The Clojure-focused setup is covered in [the lean-clj post](/blog/2026/311be4), and the multi-language architecture is detailed in [the leanfran post](/blog/2026/21ebbd).


## leanassay

[conao3/lean-leanassay](https://github.com/conao3/lean-leanassay) is a mutation testing tool for Lean 4 theorems.
It runs intentionally broken implementations against your theorems to check whether the theorems actually fail when the behavior breaks.

Details and measurements are in [the leanassay post](/blog/2026/e3d3ca).


## lsp-touchstone

[conao3/rust-lsp-touchstone](https://github.com/conao3/rust-lsp-touchstone) strictly checks whether LSP servers and clients follow the Language Server Protocol specification.

Its design and findings are described in [the lsp-touchstone post](/blog/2026/45f8b5).


## cljember

[conao3/rust-cljember](https://github.com/conao3/rust-cljember) is a CLI that combines Tree-sitter code exploration and warm nREPL management for AI agents.

It supports `deps.edn`, `project.clj`, and `bb.edn` projects, keeping project inspection and REPL evaluation fast.

Design details and usage are in [the cljember post](/blog/2026/f5300d).


# Design boundaries and limits


## Do not replace existing tools

Well-established tools already cover these areas.

-   Syntax linting with clj-kondo
-   Editor completion and navigation with clojure-lsp
-   Runtime validation with Malli

Rather than replacing them, my tools build on their output and Malli schemas to add static type soundness and inspectable execution plans on top.


## Expand from a zero-false-positive core

Trying to type-check every Clojure macro and dynamic reflection pattern leads to noisy false positives that developers end up ignoring.
I grow coverage from the subset where a warning signals a definite bug with zero false positives.

Where a type cannot be determined statically, the checker emits no warning.


## Cover what formal proofs leave out with tests

Lean 4 proofs only cover properties of the Lean model itself.
Agreement with the code generator, the JVM runtime, and actual Clojure behavior lies outside the proof, so I verify that gap with tests.

-   Checking cljsound against real Clojure 1.12.7 evaluation results
-   Differential testing
-   Mutation testing


# Project overview

Here is how each project and post fits together.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Layer</th>
<th scope="col" class="org-left">Project</th>
<th scope="col" class="org-left">Role</th>
<th scope="col" class="org-left">Links</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Runtime and stdlib</td>
<td class="org-left">Clojure core reports</td>
<td class="org-left">Bug finding and upstream reporting with Lean 4 and differential testing</td>
<td class="org-left"><a href="/blog/2026/e4f733">Post</a> / <a href="/en/contributions/">Reports</a></td>
</tr>

<tr>
<td class="org-left">Runtime and stdlib</td>
<td class="org-left">Guava test suite</td>
<td class="org-left">Parallel Stream bug finding via guava-testlib</td>
<td class="org-left"><a href="/blog/2026/2d73c1">Post</a> / <a href="/en/contributions/">Reports</a></td>
</tr>

<tr>
<td class="org-left">Runtime and stdlib</td>
<td class="org-left">conao3/lean-leanclove</td>
<td class="org-left">clojure.core, string, set, and transducer functions defined in Lean 4 with theorems</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanclove">GitHub</a></td>
</tr>

<tr>
<td class="org-left">Runtime and stdlib</td>
<td class="org-left">Math cheat sheet</td>
<td class="org-left">clojure.core input/output specs in math notation, tested on Clojure</td>
<td class="org-left"><a href="/blog/2026/315a71">Cheat sheet</a></td>
</tr>

<tr>
<td class="org-left">Runtime boundary</td>
<td class="org-left">conao3/clojure-clantic</td>
<td class="org-left">Coerce and validate plain Clojure maps in one call</td>
<td class="org-left"><a href="https://github.com/conao3/clojure-clantic">GitHub</a> / <a href="/blog/2026/771955">Post</a></td>
</tr>

<tr>
<td class="org-left">Static typing and LSP</td>
<td class="org-left">conao3/rust-cljsound</td>
<td class="org-left">Static Malli schema checking with a Lean 4 verified core</td>
<td class="org-left"><a href="https://github.com/conao3/rust-cljsound">GitHub</a> / <a href="/blog/2026/771955">Post</a></td>
</tr>

<tr>
<td class="org-left">Static typing and LSP</td>
<td class="org-left">TypeScript 7.1 Content Mappers</td>
<td class="org-left">TypeScript 7.1 type checking and LSP on .clj via cljsound</td>
<td class="org-left"><a href="/blog/2026/491a1a">Post</a></td>
</tr>

<tr>
<td class="org-left">Practical library</td>
<td class="org-left">conao3/clojure-grafir</td>
<td class="org-left">GraphQL engine with EDN execution plans and a Lean 4 verified core</td>
<td class="org-left"><a href="https://github.com/conao3/clojure-grafir">GitHub</a> / <a href="/blog/2026/05b32a">Post</a></td>
</tr>

<tr>
<td class="org-left">Shared foundation</td>
<td class="org-left">conao3/lean-leanfran</td>
<td class="org-left">Bidirectional compiler between Lean 4 and Clojure, Rust, and more</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanfran">GitHub</a> / <a href="/blog/2026/21ebbd">Post</a></td>
</tr>

<tr>
<td class="org-left">Shared foundation</td>
<td class="org-left">conao3/lean-leanassay</td>
<td class="org-left">Mutation testing to measure Lean 4 theorem strength</td>
<td class="org-left"><a href="https://github.com/conao3/lean-leanassay">GitHub</a> / <a href="/blog/2026/e3d3ca">Post</a></td>
</tr>

<tr>
<td class="org-left">Shared foundation</td>
<td class="org-left">conao3/rust-lsp-touchstone</td>
<td class="org-left">Strict LSP client and server specification testing</td>
<td class="org-left"><a href="https://github.com/conao3/rust-lsp-touchstone">GitHub</a> / <a href="/blog/2026/45f8b5">Post</a></td>
</tr>

<tr>
<td class="org-left">Shared foundation</td>
<td class="org-left">conao3/rust-cljember</td>
<td class="org-left">Tree-sitter code exploration and warm nREPL CLI for deps.edn, project.clj, and bb.edn</td>
<td class="org-left"><a href="https://github.com/conao3/rust-cljember">GitHub</a> / <a href="/blog/2026/f5300d">Post</a></td>
</tr>
</tbody>
</table>


# Ongoing updates

Going forward, I plan to widen cljsound's coverage of real-world Clojure idioms and add more verified-core examples across practical libraries including clantic and Grafir.

As coverage grows and new Clojure projects are released, I will keep this map and the [portfolio OSS map](/en/portfolio/) up to date together.

