Title: I Built gh-lookout to Wait for GitHub Actions CI Without Hitting API Limits
Date: 2026-12-06 00:15
Updated: 2026-12-06 00:15
Lang: en
Original: /blog/2026/bc0993
Tags: rust lean github-actions ci ai-agent cloudflare formal-verification release gh-lookout lean-leanfran lean-leanassay


Multiple AI agents working in parallel stack up `gh run watch` calls after each push.
As shown in its [source](https://github.com/cli/cli/blob/v2.105.0/pkg/cmd/run/watch/watch.go#L231-L241), `gh run watch` makes two REST API requests (one for the run and one for its jobs) at 3-second intervals by default, consuming 2,400 requests per hour for a single agent.

Three agents waiting at once reach 7,200 requests per hour, passing the [5,000-request hourly REST API limit](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) for signed-in users.
I built gh-lookout, a `gh` CLI extension that receives GitHub App `workflow_run` webhooks on the public service [lookout.conao3.com](https://lookout.conao3.com/) and wakes a thin CLI over WebSocket.
You do not need a local daemon or a public port on your machine, and the same `gh lookout wait` command switches to shared server-side polling for external open-source repositories without the App installed.

The source lives at [conao3/gh-lookout](https://github.com/conao3/gh-lookout) under the [Apache-2.0](https://github.com/conao3/gh-lookout/blob/v0.2.0/LICENSE) license.
This post covers [v0.2.0](https://github.com/conao3/gh-lookout/releases/tag/v0.2.0), detailing [lookout.conao3.com](https://lookout.conao3.com/) on Cloudflare Workers and Durable Objects, shared polling for external open-source repositories, and the commit verdict model verified in Lean 4 and compiled to TypeScript.

<div class="github-card" data-repo="conao3/gh-lookout"><a href="https://github.com/conao3/gh-lookout"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>gh-lookout</strong></span></span><span class="github-card-description">Wait for GitHub Actions from the command line</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #dea584"></span>Rust</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# How It Works

Three agents waiting for CI for one hour make 7,200 REST API requests with `gh run watch` versus 0 requests with `gh lookout wait`.
The chart below comes from the [lookout.conao3.com](https://lookout.conao3.com/) landing page.

![img](../../../../resources/public/img/bc0993-relay-chart.png)

gh-lookout has three parts: GitHub, the hosted service [lookout.conao3.com](https://lookout.conao3.com/), and the local `gh lookout` CLI.
You skip running a background daemon and exposing ports through Tailscale Funnel.

![img](../../../../resources/public/img/abbc02-architecture.svg)

The hosted service [lookout.conao3.com](https://lookout.conao3.com/) runs on Cloudflare Workers and splits state between per-owner `Owner` Durable Objects and per-account `User` Durable Objects.

For repositories with the public [gh-lookout](https://github.com/apps/gh-lookout) GitHub App installed, `POST /github` verifies each `workflow_run` webhook with HMAC-SHA256, deduplicates deliveries by delivery ID, and stores 14 days of run history in the `Owner` Durable Object.
Because Lookout tracks runs by commit SHA rather than pull requests, direct pushes to `master` work the same way.

Wait connections arrive at `GET /ws/wait` and sleep through the Durable Objects WebSocket Hibernation API, incurring zero duration charges while idle and answering 30-second CLI `ping` frames with `pong` without waking the Worker.
Once the next `workflow_run` webhook or post-completion settle timer wakes the `Owner` Durable Object, the Lean 4 verdict model evaluates the commit, sends the result, and closes the socket.

Before returning data for a private repository, the `User` Durable Object verifies read access with your GitHub OAuth token so accounts without read permission receive nothing.


# Installation and Usage

Install gh-lookout as a `gh` CLI extension, or run `nix run github:conao3/gh-lookout -- --help` on Nix.

```sh
gh extension install conao3/gh-lookout
gh lookout login
```

`gh lookout login` uses device-code authentication.
Open the URL and code printed in your terminal and approve the request in your browser; this works over SSH sessions and inside containers without opening local ports.

The CLI saves each machine's token to `~/.config/gh-lookout/config.toml` with mode `0600`, and one account holds up to 20 separate tokens.
You can also mint a token on [lookout.conao3.com/account](https://lookout.conao3.com/account) and pipe it into `gh lookout login --with-token`, or override it through `GH_LOOKOUT_TOKEN`.

Install the public [gh-lookout](https://github.com/apps/gh-lookout/installations/new) GitHub App on your account or organization for zero-API webhook waits and private repositories.
After that, pass a repository and commit SHA from any machine.

```sh
gh lookout wait conao3/gh-lookout 5f15b63
```

The command prints each workflow's conclusion and URL for that commit.

    conao3/gh-lookout 5f15b63 success
      CI success https://github.com/conao3/gh-lookout/actions/runs/47608418024

The command exits with 0 if all workflows pass, 1 on failure, and 3 when the commit has no CI; pass `--json` for structured output.
Run `gh lookout status` to list recent commits across watched owners or one repository.

```sh
gh lookout status conao3/gh-lookout
```

If a network blip or edge deploy drops the WebSocket mid-wait, the CLI reconnects with the original start time and remaining timeout.


# Shared Polling and Approval Waits for External OSS Repositories

You can install the GitHub App on your own account or organization, not on third-party open-source repositories where you contribute.
The `Owner` Durable Object caches installation status per repository and switches public repositories without the App to server-side polling.

```sh
gh lookout wait clojure-lsp/clojure-lsp 2ecf241
```

    clojure-lsp/clojure-lsp 2ecf241 success
      CI success https://github.com/clojure-lsp/clojure-lsp/actions/runs/47556737140

This polling path avoids draining a shared service quota and keeps API usage low:

-   Requests use the waiting user's own GitHub App OAuth token, which reads public repositories and gets denied on uninstalled private ones.
-   Concurrent agents waiting on the same repository and SHA share a single poll state inside the `Owner` Durable Object.
-   Lookout stores each response `ETag` and sends `If-None-Match` so `304 Not Modified` responses consume zero rate limit.
-   Durable Object alarms step the poll interval from 15 seconds to 30 seconds and 60 seconds, stopping as soon as the last waiting WebSocket closes.
-   Short SHAs such as 7-character prefixes resolve once via `GET /repos/{repo}/commits/{sha}`, and commits with zero runs check for active workflow definitions so repositories without Actions return exit code 3 right away.

Pull requests from external forks can pause in `action_required` pending maintainer approval, so gh-lookout returns exit code 5 upon seeing any run with `status` or `conclusion` set to `action_required` instead of waiting for timeout.
After a maintainer approves the run, running `gh lookout wait` again bypasses the `action_required` cache, fetches fresh state, and resumes normal waiting.


# Decision Logic and Theorem Auditing with Lean 4

Deciding commit completion across parallel workflows combines filtering stale run attempts, ordering running jobs against approval waits, and waiting 30 seconds after completion for follow-up workflows to start.
I wrote the three core decision functions in [lean/Lookout/Model.lean](https://github.com/conao3/gh-lookout/blob/v0.2.0/lean/Lookout/Model.lean) and compiled them into a Cloudflare Worker TypeScript module using the TypeScript backend of [leanfran](/blog/2026/21ebbd).

-   `latest` keeps the newest attempt for each run ID.
-   `verdict` computes pending, succeeded, failed, action-required, or no-CI from the latest attempts and timestamps.
-   `passedConclusion` treats `success`, `skipped`, and `neutral` as passing.

The `verdict` function takes this form:

```lean
def verdict (runs : List Run) (now waitStart lastEvent settle noCiAfter : Nat) : Verdict :=
  let rs := latest runs
  if rs.isEmpty then
    if waitStart + noCiAfter ≤ now then .noCi else .pending
  else if !(rs.all (fun r => r.completed || r.actionRequired)) then .pending
  else if rs.any (·.actionRequired) then .actionRequired
  else if now < lastEvent + settle then .pending
  else if rs.all (·.passed) then .succeeded
  else .failed
```

I proved specification theorems for all three functions in Lean 4 and audited them with mutation testing in [leanassay](/blog/2026/e3d3ca).
In `v0.2.0`, the theorems killed all 31 non-equivalent mutants out of 36 generated across the three functions (5 equivalent, 0 holes).

Lean 4 proves the decision logic that turns a list of runs into a commit verdict.
TypeScript and Rust handle Durable Object storage, WebSocket Hibernation and alarms, GitHub API calls and access checks, and CLI reconnection, backed by Worker unit tests and CLI integration tests.


# Pricing and Limitations

The hosted service [lookout.conao3.com](https://lookout.conao3.com/) gives each GitHub account 500 completed runs per week for free without delay.
Lookout counts completed runs that you wait on and deduplicates repeated waits on the same run attempt.

Runs beyond 500 in a week arrive 10 minutes late until the Monday 00:00 UTC reset, while GitHub Sponsors receive results without delay.

gh-lookout tracks GitHub Actions `workflow_run` events, so repositories that run external CI such as CircleCI or Buildkite report no CI.
Private repositories require installing the [gh-lookout GitHub App](https://github.com/apps/gh-lookout).

Command flags and development steps are in the [README](https://github.com/conao3/gh-lookout).

