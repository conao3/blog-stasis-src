Title: Agent-Ready Static Sites on the Cloudflare Workers Free Plan
Date: 2026-12-08 13:12
Updated: 2026-12-29 12:57
Lang: en
Original: /blog/2026/62c78e
Tags: cloudflare cloudflare-workers ai-agent static-site deployment blog-stasis-src blog stasis clojure markdown github-actions ci
Summary: Serve Markdown to AI agents from a static site on the Cloudflare Workers Free Plan with Transform Rules and _headers, and without running a Worker script.


Cloudflare's [Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/#availability-and-pricing) requires a Pro or higher paid plan and is unavailable on Free Plan zones.
Routing `Accept: text/markdown` through a Worker script works on the Free Plan, yet exceeding the 100,000 requests per day limit returns 429 errors.

This blog runs on Cloudflare Workers Static Assets without a Worker script, combining Transform Rules, `_headers`, and build-time files for Agent-Ready delivery.
Using the configuration in [conao3/blog-stasis-src](https://github.com/conao3/blog-stasis-src) and live `curl` responses from production, this guide walks through a zero-Worker-invocation architecture, the Transform Rules and `_headers` setup, and deployment via Workers Builds.

<div class="github-card" data-repo="conao3/blog-stasis-src"><a href="https://github.com/conao3/blog-stasis-src"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>blog-stasis-src</strong></span></span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #db5855"></span>Clojure</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# Serving Static Assets Without a Worker Script

The Cloudflare Workers Free Plan caps Worker script executions at 100,000 requests per day.
If a configuration invokes a script first via `run_worker_first`, requests past that cap receive HTTP 429.
Under the [Static Assets billing specification](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), requests that return static assets without running a Worker script are free and unlimited.

Because of that rule, `wrangler.toml` omits `main` and declares `[assets]` on its own, serving requests as static assets.
The full [wrangler.toml](https://github.com/conao3/blog-stasis-src/blob/99469e75c77a87b67f92d7e799e629cbccf6079d/wrangler.toml) in production is 10 lines long.

```toml
name = "blog-stasis-src"
compatibility_date = "2026-11-04"
workers_dev = false
preview_urls = false
routes = [{ pattern = "s.conao3.com", custom_domain = true }]

[assets]
directory = "./target"
html_handling = "auto-trailing-slash"
not_found_handling = "404-page"
```

![img](../../../../resources/public/img/bb15df-agent-ready-flow.svg)

Cloudflare offers three ways to serve Markdown for `Accept: text/markdown`.
They differ in plan requirements, Free Plan quota usage, and control over the output.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Approach</th>
<th scope="col" class="org-left">Plan and Free Tier Quota</th>
<th scope="col" class="org-left">Output Control</th>
<th scope="col" class="org-left">Use Case</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><a href="https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/#availability-and-pricing">Markdown for Agents</a></td>
<td class="org-left">Pro or higher paid plan</td>
<td class="org-left">Cloudflare converts HTML on the edge</td>
<td class="org-left">Returning existing HTML as Markdown on a paid plan</td>
</tr>

<tr>
<td class="org-left">Route via a Worker script</td>
<td class="org-left">Free Plan available; consumes 100,000 requests/day</td>
<td class="org-left">Full custom and dynamic processing</td>
<td class="org-left">Sites that need auth or request-time transforms</td>
</tr>

<tr>
<td class="org-left">Rewrite to build-time <code>.md</code> with Transform Rules</td>
<td class="org-left">Free Plan available; zero Worker invocations</td>
<td class="org-left">Complete control during the build</td>
<td class="org-left">Static sites running on the Free Plan</td>
</tr>
</tbody>
</table>

For a static site, emitting both HTML and Markdown at build time and rewriting paths at the edge keeps Worker script usage at zero even when crawler and agent traffic spikes.


# Routing Accept: text/markdown With Transform Rules

To serve HTML to browsers and Markdown to AI agents at the same URL, the zone uses two [URL Rewrite Rules](https://developers.cloudflare.com/rules/transform/url-rewrite/).
Their definitions live in [cloudflare/request-transform.json](https://github.com/conao3/blog-stasis-src/blob/99469e75c77a87b67f92d7e799e629cbccf6079d/cloudflare/request-transform.json).

```json
{
  "rules": [
    {
      "description": "markdown for the top page",
      "expression": "(http.host eq \"s.conao3.com\" and http.request.uri.path eq \"/\" and any(http.request.headers[\"accept\"][*] contains \"text/markdown\"))",
      "action": "rewrite",
      "action_parameters": {
        "uri": {
          "path": {
            "value": "/index.md"
          }
        }
      }
    },
    {
      "description": "markdown for posts",
      "expression": "(http.host eq \"s.conao3.com\" and starts_with(http.request.uri.path, \"/blog/\") and http.request.uri.path.extension eq \"\" and not ends_with(http.request.uri.path, \"/\") and any(http.request.headers[\"accept\"][*] contains \"text/markdown\"))",
      "action": "rewrite",
      "action_parameters": {
        "uri": {
          "path": {
            "expression": "concat(http.request.uri.path, \".md\")"
          }
        }
      }
    }
  ]
}
```

The first rule rewrites the root path `/` to `/index.md`.
The second appends `.md` to paths under `/blog/` that have neither a file extension nor a trailing slash.
Clients sending `Accept: */*` receive HTML, while requests whose `Accept` header includes `text/markdown` receive Markdown.

Sending `curl` requests to a live article URL confirms that `Content-Type`, `Link`, and the response body switch at the same address.

```sh
$ curl -sI https://s.conao3.com/blog/2026/baa5a7 \
  | grep -iE '^(HTTP/|content-type:|vary:|link:)'
HTTP/2 200
content-type: text/html
link: <https://s.conao3.com/sitemap.xml>; rel="sitemap"; type="application/xml", <https://s.conao3.com/llms.txt>; rel="describedby"; type="text/plain"
vary: Accept

$ curl -sI -H 'Accept: text/markdown' https://s.conao3.com/blog/2026/baa5a7 \
  | grep -iE '^(HTTP/|content-type:|vary:|link:)'
HTTP/2 200
content-type: text/markdown; charset=utf-8
link: <https://s.conao3.com/blog/2026/baa5a7>; rel="canonical"; type="text/html", <https://s.conao3.com/sitemap.xml>; rel="sitemap"; type="application/xml"
vary: Accept
```

Each Markdown document opens with the title, publish date, update date, tags, URL, and author in plain text.

```sh
$ curl -s -H 'Accept: text/markdown' https://s.conao3.com/blog/2026/baa5a7 \
  | head -n 7
# Run Claude Code and Codex CLI on NixOS Without nix-ld

Date: 2026-12-08
Updated: 2026-12-08
Tags: nix, home-manager, ai-agent, claude-code, codex, nix-agents, linux, mcp, security, dotfiles, cli, tutorial
URL: https://s.conao3.com/blog/2026/baa5a7
Author: conao3
```

During the build, embedded GitHub cards, X post cards, and YouTube cards expand into standard Markdown links and inline text.
Relative image paths and internal blog links are rewritten to absolute URLs so the Markdown file resolves links on its own.


# Setting Vary, Link, and Content-Type in \_headers

Response headers are handled through Cloudflare's [Static Assets \_headers](https://developers.cloudflare.com/workers/static-assets/headers/) file.
The build copies [resources/\_headers](https://github.com/conao3/blog-stasis-src/blob/99469e75c77a87b67f92d7e799e629cbccf6079d/resources/_headers) to `target/_headers`, saving the Free Plan Transform Rules quota for URL rewrites.

```text
/*
  Vary: Accept
  Link: <https://s.conao3.com/sitemap.xml>; rel="sitemap"; type="application/xml", <https://s.conao3.com/llms.txt>; rel="describedby"; type="text/plain"

/
  Link: <https://s.conao3.com/index.md>; rel="alternate"; type="text/markdown"

/*.md
  ! Link
  Content-Type: text/markdown; charset=utf-8

/*.org
  ! Link
  Content-Type: text/plain; charset=utf-8

/index.md
  Link: <https://s.conao3.com/>; rel="canonical"; type="text/html", <https://s.conao3.com/sitemap.xml>; rel="sitemap"; type="application/xml"

/blog/:year/:id.md
  Link: <https://s.conao3.com/blog/:year/:id>; rel="canonical"; type="text/html", <https://s.conao3.com/sitemap.xml>; rel="sitemap"; type="application/xml"
```

This file prevents three recurring header problems.

First, `/*` adds `Vary: Accept` so caches separate HTML and Markdown responses served at the same URL.

Second, `.md` and `.org` receive explicit UTF-8 `Content-Type` headers.
By default, Static Assets omits the charset on `.md` and serves `.org` as `application/vnd.lotus-organizer`.
Overriding them with `text/markdown; charset=utf-8` and `text/plain; charset=utf-8` fixes garbled multibyte text and unwanted downloads.

Third, `/*.md` uses `! Link` to clear the inherited `/*` header before attaching `rel="canonical"` pointing back to the HTML page.
Going the other direction from article HTML to Markdown fails in `_headers` because the `/blog/:year/:id` pattern matches `.md` and `.org` too and causes a collision.
HTML pages declare `rel="alternate" type="text/markdown"` inside `<head>` so `_headers` stays clean.


# Adding llms.txt, robots.txt, and Search for Agents

To help agents map the site and jump to relevant pages, the build outputs [llms.txt](https://llmstxt.org/), `robots.txt`, `sitemap.xml`, and JSON-LD alongside the pages.

`llms.txt` describes the blog, states when to reference it, explains how to fetch pages via `Accept: text/markdown`, and lists key pages and recent posts.
`robots.txt` sets `Allow: /` and `Content-Signal: search=yes, ai-input=yes, ai-train=no` for `User-agent: *` and major AI crawlers, allowing search and answer citation while opting out of model training.

```text
User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Allow: /
```

Site search runs on Cloudflare's [Search for Agents](https://developers.cloudflare.com/ai-search/how-to/search-for-agents/).
A GET request to `https://s.conao3.com/.well-known/search?q=<term>` returns search results as Markdown, and Cloudflare injects `agent:instructions` and `agent:endpoint` meta tags into each HTML page.

```sh
$ curl -sI 'https://s.conao3.com/.well-known/search?q=nix-agents' \
  | grep -iE '^(HTTP/|content-type:)'
HTTP/2 200
content-type: text/markdown; charset=utf-8
```

Scanning `https://s.conao3.com` with two public Agent-Ready checkers produced these results at the time of writing.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Checker</th>
<th scope="col" class="org-left">Score / Result</th>
<th scope="col" class="org-left">Remaining Gaps</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><a href="https://isitagentready.com/">isitagentready.com</a></td>
<td class="org-left">Level 5 (Agent-Native)</td>
<td class="org-left">DNS-AID check failed</td>
</tr>

<tr>
<td class="org-left"><a href="https://is-agentic.com/">is-agentic.com</a></td>
<td class="org-left">100 points (Essential 80/80, Recommended 16.7/20)</td>
<td class="org-left">About, Contact, and Privacy pages; API docs</td>
</tr>
</tbody>
</table>


# Deploying Through Workers Builds Without an API Token

Because this blog builds with Clojure, Nix, and Node, the standard Workers Builds image cannot compile it from source.
GitHub Actions (`deploy.yml`) builds the site, uploads `build/dist.tar.gz` to the `site` GitHub Release, and pushes its SHA-256 hash in `SITE_SHA256` to the `deploy` branch.

Cloudflare Workers Builds watches the `deploy` branch, downloads the archive with `make fetch-site`, verifies the SHA-256 digest, and runs `npx wrangler deploy`.
The full setup for keeping Cloudflare API tokens out of GitHub Secrets and making the tar archive reproducible is documented in [Deploying GitHub Actions builds to Cloudflare Workers without an API token in GitHub](/blog/2026/881c64).


# Limits of This Static Setup

Serving static assets without a Worker script comes with four constraints.

-   Transform Rules do not run in `wrangler dev`, so you verify `Accept: text/markdown` routing by running `curl` against the deployed URL.
-   Sending `Accept: text/markdown` to a nonexistent path under `/blog/` rewrites the path before returning the 404 page, leaving the HTML 404 response with `Content-Type: text/markdown`.
-   A Free Plan zone allows up to 10 Transform Rules across URL rewrites and response header modifications, which limits setups that need per-subdomain custom rules.
-   The rule expression checks whether `Accept` contains `text/markdown` without parsing `q` quality weights.


# Closing

Markdown for Agents is unavailable on the Cloudflare Workers Free Plan, yet build-time `.md` files, two Transform Rules, and `_headers` cover `Accept: text/markdown` with zero Worker invocations.
If you are preparing a static site for AI agents, start with what Static Assets and Transform Rules cover before adding a Worker script.
For other apps on the same Workers Free Plan, see [jprs-secom-revoke](/blog/2026/97c448) for static asset shards with raw TCP sockets and [Cloudflare Agents SDK on the Workers Free Plan](/blog/2026/300455) for Durable Objects and AI agents.

