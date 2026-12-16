Title: 430K Views on Cloudflare Free: Traffic and Cache Pitfalls
Date: 2026-12-15 23:25
Updated: 2026-12-15 23:25
Lang: en
Original: /blog/2026/6032e7
Tags: cloudflare cloudflare-workers static-site lean lean-pekopuzzle lean-leanfran typescript analytics performance puzzle spa mobile seo formal-verification


On 2026-12-09 I launched [Find Pekora](https://pekopuzzle.conao3.com/), a 9x9 logic puzzle built with Lean 4 proofs compiled to browser TypeScript.
The launch post on X reached 1.81M impressions, bringing 430K page views and 5.8M edge requests to Cloudflare Workers Static Assets in the first week at $0 cost with zero rate limits or server errors.
I covered the solver design and Lean 4 proofs in the [launch post](/blog/2026/968559).

The first half of this report presents the X reach and seven-day Cloudflare traffic data.
The second half documents three static-cache pitfalls exposed under load and three engineering practices for browser-only web apps.

<div class="github-card" data-repo="conao3/lean-pekopuzzle"><a href="https://github.com/conao3/lean-pekopuzzle"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-pekopuzzle</strong></span></span><span class="github-card-description">1-Star Star Battle / Queens logic puzzle with Lean 4 soundness &amp; uniqueness proofs compiled to browser TypeScript via leanfran</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/b5eaae-traffic.svg)


# X Reach and First-Week Traffic Measurements

At 16:33 JST on 2026-12-09, I quoted the post for the fan-made puzzle "Raden o Sagase" and stated one difference: Lean 4 proofs remove guessing moves from the board.
That launch post reached 1.81M impressions, 8,400 bookmarks, 3,500 likes, 460 quote posts, and 510 reposts.

<div class="tweet-card"><a href="https://x.com/conao_3/status/2130566401643405705"><span class="tweet-card-header"><img class="tweet-card-avatar" src="/assets/icon.jpg" alt=""><span class="tweet-card-author"><strong>conao3</strong><span>@conao_3</span></span><svg class="tweet-card-logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></span><span class="tweet-card-text">めっちゃおもしろい！</span><span class="tweet-card-text">運ゲー部分になっちゃうところが気になったのでLeanで証明して、そういう盤面に絶対にならないようにしたものを作った。</span><span class="tweet-card-text">ヒント機能とかも実装できてゲームとしてもより楽しくなったかも。</span><span class="tweet-card-text">https://pekopuzzle.conao3.com</span><span class="tweet-card-media" data-count="3"><img src="/img/tweet-2130566401643405705-1.jpg" alt="ポストの画像" loading="lazy"><img src="/img/tweet-2130566401643405705-2.jpg" alt="ポストの画像" loading="lazy"><img src="/img/tweet-2130566401643405705-3.jpg" alt="ポストの画像" loading="lazy"></span><time class="tweet-card-time" datetime="2026-12-09T16:33:08+0900">2026-12-09 16:33</time></a></div>

Bookmarks outpaced likes by 2.4x, and quote posts matched reposts.
Players save a puzzle link to open later and share clear results as quote posts, which matches this engagement ratio.

Cloudflare recorded these metrics for [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/) during the seven days through 2026-12-16 JST.

-   Page views: about 430K total, peaking at about 120K on 2026-12-10 and about 9,500 in the 22:00 JST hour that night.
-   Referrers: 55% (about 230K) from X via `t.co`, 43% (about 180K) from direct visits and in-app browsers, and 2% (about 8,400) from `flamelitt.com`.
-   Devices and region: 97% mobile, 2.5% desktop, 0.3% tablet, with 99% of traffic from Japan.
-   Edge load: about 5.8M HTTP requests and about 47 GiB transferred, with zero 429 or 5xx responses.
-   Reach estimate: unique IPs across the `conao3.com` zone rose from about 20K in the prior week to about 250K, a +230K gain that matches dividing 47 GiB by the 225 KB initial load (about 220K loads).

I shipped updates throughout the week in response to X feedback.
At 17:45 JST on 2026-12-14, I quoted the launch post in a standalone post announcing "Auto Pekora", which reached 81K impressions and drove a second traffic spike to about 5,400 page views at 19:00 JST.

<div class="tweet-card"><a href="https://x.com/conao_3/status/2132396556997259615"><span class="tweet-card-header"><img class="tweet-card-avatar" src="/assets/icon.jpg" alt=""><span class="tweet-card-author"><strong>conao3</strong><span>@conao_3</span></span><svg class="tweet-card-logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></span><span class="tweet-card-text">まじでこんなことやってる場合じゃないんだが無限に時間溶けるこれ。</span><span class="tweet-card-text">「自動ぺこら」追加しました。基本ルールで確定できるぺこらをシステムが見つけてくれます。</span><span class="tweet-card-media" data-count="1"><img src="/img/tweet-2132396556997259615-1.jpg" alt="ポストの画像" loading="lazy"></span><time class="tweet-card-time" datetime="2026-12-14T17:45:31+0900">2026-12-14 17:45</time></a></div>

Out of 75 commits during the week, I pushed 27 before the launch post and 48 after it.
The table lists the visible UI and gameplay updates by date in JST.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-right" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-right">Date</th>
<th scope="col" class="org-left">Visible UI and Gameplay Updates</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-right">2026-12-09</td>
<td class="org-left">Launched 9x9 board with Pastel and CUD color themes, Pekora SVG icons, logic guide, and Japanese and English toggle</td>
</tr>

<tr>
<td class="org-right">2026-12-10</td>
<td class="org-left">Added batch hint display and apply, top "Pekora" tier with Lv5 Mixed Hall, "Why that worked" explanation, board permalink sharing, and clear timer</td>
</tr>

<tr>
<td class="org-right">2026-12-11</td>
<td class="org-left">Added Lv3 common conflict and introductory "Peko" tier for five tiers total, Pekora-only and X-only clear stamps, and Auto X ripple animation</td>
</tr>

<tr>
<td class="org-right">2026-12-13</td>
<td class="org-left">Added JSON backup for progress and settings, hint-cap selector inside the hint card, 300ms double-tap timing, touch-interruption recovery, and dashed answer frames on game over</td>
</tr>

<tr>
<td class="org-right">2026-12-14</td>
<td class="org-left">Added "Auto Pekora" feature</td>
</tr>

<tr>
<td class="org-right">2026-12-16</td>
<td class="org-left">Added OGP card image, real favicon files, and author plus tool-directory links in the footer and About modal</td>
</tr>
</tbody>
</table>


# Lesson 1: Half of the 5.8M Requests Were HTTP 304 Revalidations

Moving all computation into the browser and serving static files through a scriptless Cloudflare Workers Static Assets deployment keeps load and billing at zero during a viral spike.
I documented the conditions for free unlimited static hosting in my [Agent-Ready static site guide](/blog/2026/bb15df).
Running board generation or hint search behind a Worker script would have crossed the [100K daily free request limit](https://developers.cloudflare.com/workers/platform/limits/) on 2026-12-10 at 120K page views.

Across the 5.8M edge requests, HTTP 304 revalidations accounted for about 2.9M requests, or 50% of total traffic.
The remaining responses consisted of about 2.2M HTTP 200 responses, about 770K HTTP 204 responses from Cloudflare Web Analytics `/cdn-cgi/rum` beacons, and about 850 client disconnects with status 499.

![img](../../../../resources/public/img/b5eaae-requests.svg)

In an HTTP 304 revalidation, a browser asks the server whether a cached image or script has changed and receives an empty confirmation when the file matches.
Revalidations add no payload bandwidth, yet each check consumes an HTTP round trip.
Three caching and routing mistakes caused the 304 volume and extra HTML responses.


## Problem 1: Two Unhashed SVGs Caused 72% of All 304 Responses

Splitting the 2.9M HTTP 304 responses by path showed about 1.7M for `/pekora.svg` and about 360K for `/pekora-clear.svg`, making two icon files responsible for 72% of all revalidations.
During that week, `web/src/icons.ts` loaded both files from fixed paths under `web/public/`, so Vite emitted no content hash and Cloudflare served its default `Cache-Control: public, max-age=0, must-revalidate` header on each render.

Place any image rendered across the UI under `src/assets/` so the bundler hashes it into `/assets/*` for long-term caching.
In the [SVG hashing and SPA disable commit](https://github.com/conao3/lean-pekopuzzle/commit/573da63), I moved both SVGs to `web/src/assets/`, imported them from [web/src/icons.ts](https://github.com/conao3/lean-pekopuzzle/blob/573da63/web/src/icons.ts), and switched them to one-year `immutable` delivery.


## Problem 2: Missing \_headers Revalidated 820K Hashed JS and CSS Requests

The remaining 28% of HTTP 304 responses (about 820K requests) hit hashed JS and CSS files under `/assets/*`.
Because [Cloudflare Workers Static Assets default headers](https://developers.cloudflare.com/workers/static-assets/headers/) attach `max-age=0, must-revalidate` to all files, browsers revalidate hashed bundles unless you deploy `web/public/_headers`.

Adding a long-term cache rule to [web/public/\_headers](https://github.com/conao3/lean-pekopuzzle/blob/573da63/web/public/_headers) in the [headers setup commit](https://github.com/conao3/lean-pekopuzzle/commit/56ba104) cut the 304 share from 55% to 43%.
The two unhashed SVGs from Problem 1 accounted for the bulk of the remaining 43%.

```text
/assets/*
  Cache-Control: public, max-age=31536000, immutable
```


## Problem 3: SPA Fallback and immutable Cached Missing URLs as HTML for a Year

During the measured week, [notFoundHandling](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) used `single-page-application`, so Cloudflare returned `index.html` with HTTP 200 for missing paths.
Missing icon files alone generated about 170K HTML responses across three paths: about 58K each for `/apple-touch-icon.png` and `/apple-touch-icon-precomposed.png`, plus about 56K for `/favicon.ico`.

Combining SPA fallback with the `/assets/*` `immutable` rule from Problem 2 creates a worse failure mode: a request to a missing `/assets/nope-12345678.js` or an outdated bundle hash receives `index.html` as HTTP 200 cacheable for one year.
Because this app uses query parameters `?b=` and `?lang=` with no path routing, I changed `notFoundHandling` in [web/cloudflare.config.ts](https://github.com/conao3/lean-pekopuzzle/blob/573da63/web/cloudflare.config.ts) to `none` so missing paths return HTTP 404.

```typescript
export default {
  worker: {
    name: "lean-pekopuzzle",
    compatibilityDate: "2026-12-09",
    workersDev: false,
    previewUrls: false,
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "none",
    },
    domains: ["pekopuzzle.conao3.com"],
  },
};
```


# Lesson 2: The Distribution Funnel and Analytics Limits

Comparing metrics from the launch post down to the game, technical write-up, and GitHub repository highlights how distribution behaves on X.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Stage</th>
<th scope="col" class="org-left">Measured Value</th>
<th scope="col" class="org-left">Notes</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Launch post</td>
<td class="org-left">1.81M views, 8,400 bookmarks, 3,500 likes, 460 quotes, 510 reposts</td>
<td class="org-left">Game URL placed in main post</td>
</tr>

<tr>
<td class="org-left">Reply 1</td>
<td class="org-left">62K views, 51 likes, 43 bookmarks</td>
<td class="org-left">3.4% of main post views, write-up URL</td>
</tr>

<tr>
<td class="org-left">Reply 2</td>
<td class="org-left">25K views, 0 engagements</td>
<td class="org-left">1.4% of main post views, GitHub URL</td>
</tr>

<tr>
<td class="org-left">Puzzle app</td>
<td class="org-left">430K page views in 7 days (230K <code>t.co</code>, 180K direct and in-app)</td>
<td class="org-left">Includes links shared by other users</td>
</tr>

<tr>
<td class="org-left">Write-up post</td>
<td class="org-left">4,700 page views in 7 days</td>
<td class="org-left">Up to 7.6% of Reply 1 views</td>
</tr>

<tr>
<td class="org-left">GitHub repo</td>
<td class="org-left">2,100 views, 1,600 uniques, 6 stars in 14 days</td>
<td class="org-left">12 referrals from <code>t.co</code></td>
</tr>
</tbody>
</table>

Three distribution and analytics lessons stand out from those numbers.

-   Moving a link into a reply cuts reach by about 30x: Reply 1 received 3.4% of the launch post's views, and feature updates posted as replies drew 130 to 1,100 views compared to 81K views for a standalone quote post.
-   Players and developers form separate audiences: 1.81M views and 430K page views yielded 6 GitHub stars, while the write-up's 4,700 views reflect developer reach.
-   Static hosting hides gameplay telemetry: cookie-free [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) reports [Visits](https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics/) near page views on a single-screen app and gives zero visibility into puzzles solved, difficulty mix, or hint usage.


# Lesson 3: Three Implementation Patterns for Browser-Only Apps

Static delivery removes server load, shifting operational risk into browser-side logic execution, on-device storage, and mobile touch handling.


## Design 1: One Proven Logic Path with Worker Fallback

Compiling Lean 4 source to TypeScript with [leanfran](/blog/2026/21ebbd) lets one proven implementation run inside Web Workers, in the synchronous main-thread fallback, and in Node unit tests without rewriting logic.
Earlier TypeScript code kept about 410 lines of handwritten deduction rules for move scoring, which drifted from the Lean engine: placing a Pekora over an X lowered earned points, and scoring disagreed with "Why that worked" on the same move.
I deleted that handwritten solver in the [Lean deduction unification commit](https://github.com/conao3/lean-pekopuzzle/commit/266e2e1) so all paths share one engine.

In [web/src/logicDispatch.ts](https://github.com/conao3/lean-pekopuzzle/blob/4549d2d/web/src/logicDispatch.ts), both the Worker and the main thread invoke the same `dispatchLogicRequest` function.

```typescript
export function dispatchLogicRequest(req: LogicWorkerRequest): LogicWorkerResponse {
  switch (req.kind) {
    case "classify": {
      const level = Number(
        Pekopuzzle.classifyMoveFlat(SIZE, req.flatRegions, req.prevFlat, req.r, req.c, req.mark),
      );
      return { id: req.id, kind: req.kind, level };
    }
    case "explain":
      return { id: req.id, kind: req.kind, explanation: explainPlayerMove(...) };
    case "hint":
      return { id: req.id, kind: req.kind, hint: findHumanHint(...) };
    case "loadShared":
      return { id: req.id, kind: req.kind, puzzle: loadSharedPuzzle(req.code) };
  }
}
```

The client in [web/src/logicClient.ts](https://github.com/conao3/lean-pekopuzzle/blob/4549d2d/web/src/logicClient.ts) prioritizes interactive hint and explanation requests ahead of queued scoring and drains pending work onto the main thread if Worker startup fails.
The pool in [web/src/puzzlePool.ts](https://github.com/conao3/lean-pekopuzzle/blob/4549d2d/web/src/puzzlePool.ts) caps puzzle search at 2.5 seconds and falls back to pre-verified backup boards, so open tabs avoid blank screens even after a deploy replaces hashed Worker URLs.

This setup carries a bundle tradeoff: `leanfran` emits a 1.2 MB `Api.ts`, and Vite bundles copies of it into `index`, `logicWorker`, and `puzzleWorker`.
About 110 KB of the 225 KB initial transfer goes to shipping that generated code three times, leaving room to merge the two Workers into one.


## Design 2: Refuse to Overwrite Unreadable localStorage

Once an app goes live, `localStorage` acts as a production database that you cannot migrate from the server.
I shipped Lv6 bifurcation chains in a [production deploy](https://github.com/conao3/lean-pekopuzzle/commit/3ebf86a) and [removed](https://github.com/conao3/lean-pekopuzzle/commit/32a7110) them 48 minutes later due to tap lag and readability issues, yet any player who cleared a board during those 48 minutes holds a 6-element `levelCounts` array on disk.

Catching `JSON.parse` or storage errors and returning default zeros wipes a player's history on the next point award after a transient read failure.
In [web/src/progress.ts](https://github.com/conao3/lean-pekopuzzle/blob/4549d2d/web/src/progress.ts), split out in the [progress protection commit](https://github.com/conao3/lean-pekopuzzle/commit/989cf39), `decode` throws on unrecognized data and trips an in-memory latch that blocks further writes.

```typescript
function decode(raw: string): PlayerProgress {
  const data = JSON.parse(raw);
  if (
    !data ||
    ![data.totalPoints, data.clearedCount, data.streak, data.bestStreak].every(validCount) ||
    !Array.isArray(data.levelCounts) ||
    data.levelCounts.length < 4 ||
    !data.levelCounts.every(validCount)
  ) {
    throw new Error("Unrecognized progress data");
  }
  if (data.levelCounts.length === 4) data.levelCounts.push(0);
  return data;
}
```

The store also saves an untouched backup under `pekopuzzle_progress_v1.original` before the first write, rejects decreasing scores or clear counts, and uses `navigator.locks` to merge cross-tab updates.
Unit tests in `web/progress.test.ts` cover 4-element, 5-element, and 6-element records alongside read-error recovery.


## Design 3: Touch Recovery for 97% Mobile Traffic Beyond the Proof

With 97% of sessions on phones, long-press context menus and app switches drop `pointerup` and `pointercancel` events.
Waiting for the previous gesture to finish freezes the board, so the [touch recovery fix](https://github.com/conao3/lean-pekopuzzle/commit/02762b9) resets gesture state on each new primary `pointerdown` and clears state on `lostpointercapture` and `blur`.

Double-tap detection measures the 300ms window from the first finger lift to the second touch, absorbing finger-speed variance.

Proof soundness and playability solve different problems.
Hints pick the rule that eliminates the most new cells, and [web/src/autoAssist.ts](https://github.com/conao3/lean-pekopuzzle/blob/4549d2d/web/src/autoAssist.ts) checks Auto Pekora placements against the verified solution so a player's mistaken X cannot trigger a wrong placement.

Having `make check` run the Lean build, axiom audit, Vite build, and Node tests in one command sped up live fixes.
After an X reply suggested a common-conflict rule, I added about 100 lines of Lean code and proofs in the [common conflict commit](https://github.com/conao3/lean-pekopuzzle/commit/f731a29), passed verification in 15 minutes, and deployed 30 minutes later.


# Summary

Check five items before launching a browser-only static web tool to avoid rework during a traffic spike.

-   Hash UI images alongside JS and CSS under `/assets/*` and attach `immutable` cache headers.
-   Disable SPA fallback on apps that use query parameters for state.
-   Place write-up and repository links in the launch post body or inside the app UI.
-   Refuse to overwrite unreadable `localStorage` data with defaults and keep an original backup copy.
-   Pair Web Workers with a synchronous fallback and reset mobile touch state on each new primary `pointerdown`.

You can play the game at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/) and read the source and Lean 4 proofs in [conao3/lean-pekopuzzle](https://github.com/conao3/lean-pekopuzzle).

