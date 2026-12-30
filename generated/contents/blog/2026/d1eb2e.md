Title: Codex CLI 0.178.0 in CI: Why Failures Emit turn.completed
Date: 2026-12-16 14:45
Updated: 2026-12-29 12:57
Lang: en
Original: /blog/2026/8d8953
Tags: codex ai-agent cli ci json jq shell linux testing release-notes
Summary: Parsing Codex CLI 0.178.0 codex exec --json in GitHub Actions CI: why failed runs still emit turn.completed, new JSONL events, and reliable exit checks.


CI pipelines such as GitHub Actions and automation scripts run Codex CLI non-interactively with `codex exec --json` and judge each run from its JSONL stream and exit code.
On 2026-12-15, OpenAI released Codex CLI [rust-v0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0), adding tool calls, subagent activity, and `severity: "warning"` for configuration warnings to that JSONL stream.

Separating warnings from errors helps, yet checking the exit code or `turn.completed` alone still misclassifies failed runs in CI.
In a live `0.178.0` run, a shell command fails mid-run, yet the turn finishes with `turn.completed` and the CLI exits 0.

The source code also contains the reverse path, where the CLI exits 1 while logging a warning instead of a turn error.
I compared live traces and source code between `0.177.1` and `0.178.0` and wrote a shell and `jq` wrapper that keeps the CLI exit code while reporting failed, declined, and interrupted operations.

<div class="github-card" data-repo="openai/codex"><a href="https://github.com/openai/codex"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>openai/<strong>codex</strong></span></span><span class="github-card-description">Coding agent that runs in your terminal</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #dea584"></span>Rust</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/d1eb2e-exec-json-ci-flow.svg)


# Filtering Out Warnings Does Not Decide CI Status

`codex exec --json` streams one JSON object per line to standard output for a single run.
Interactive sessions save `rollout-*.jsonl` files under `~/.codex/sessions/` with timestamps and a `payload` wrapper, whereas `codex exec --json` outputs timestamp-free `ThreadEvent` records.

In `0.178.0`, [PR #66906](https://github.com/openai/codex/pull/66906) attaches `severity: "warning"` to configuration warnings and deprecation notices.
The event type itself stays `error` so existing parsers keep working.

Distinguishing warnings from errors helps, yet dropping warnings does not settle CI status.
On NixOS (Linux 6.18.65), I gave `0.177.1` and `0.178.0` the same prompt against the live API, captured three JSONL traces, and recorded the CLI exit code for each run.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-right" />

<col  class="org-right" />

<col  class="org-right" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Trace</th>
<th scope="col" class="org-left">Version and layout</th>
<th scope="col" class="org-right">Explicit warnings</th>
<th scope="col" class="org-right">Unlabeled item errors</th>
<th scope="col" class="org-right">Top-level errors</th>
<th scope="col" class="org-left">command_execution result</th>
<th scope="col" class="org-left">Turn end and exit code</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">live-0.177.1</td>
<td class="org-left">0.177.1</td>
<td class="org-right">0</td>
<td class="org-right">2</td>
<td class="org-right">0</td>
<td class="org-left">L7 completed, exit 0</td>
<td class="org-left">L13 turn.completed, exit 0</td>
</tr>

<tr>
<td class="org-left">live-0.178.0</td>
<td class="org-left">0.178.0 with code-mode-host</td>
<td class="org-right">2</td>
<td class="org-right">0</td>
<td class="org-right">3</td>
<td class="org-left">L15 failed, exit null</td>
<td class="org-left">L25 turn.completed, exit 0</td>
</tr>

<tr>
<td class="org-left">live-0.178.0-missing-host</td>
<td class="org-left">0.178.0 binary alone</td>
<td class="org-right">3</td>
<td class="org-right">0</td>
<td class="org-right">0</td>
<td class="org-left">None recorded</td>
<td class="org-left">L19 turn.completed, exit 0</td>
</tr>
</tbody>
</table>

In `live-0.178.0`, lines 5 through 7 emit three top-level `error` events reporting WebSocket 403 reconnects.
Line 15 records a failed `command_execution`, line 24 reports that the model could not run the command, and line 25 closes the turn.

`turn.completed` marks the end of the turn itself, so a single failed command triggers neither `turn.failed` nor a non-zero CLI exit code.
Lines 15 and 25 of `live-0.178.0` show that sequence, with the shell path anonymized to `/bin/sh`:

```json
{"type":"item.completed","item":{"id":"item_6","type":"command_execution","command":"/bin/sh -lc 'uname -sr'","aggregated_output":"","exit_code":null,"status":"failed"}}
{"type":"turn.completed","usage":{"input_tokens":81486,"cached_input_tokens":77123,"cache_write_input_tokens":0,"output_tokens":257,"reasoning_output_tokens":0}}
```

The reverse mismatch appears in the multi-turn goal feature, where [PR #66928](https://github.com/openai/codex/pull/66928) waits for follow-up turns to start.
Looking at [the 30-second wait start](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/exec/src/lib.rs#L1772-L1776), [the timeout handler](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/exec/src/lib.rs#L1653-L1656), and [the exit decision](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/exec/src/lib.rs#L1821-L1828), a second goal turn can fail to start within 30 seconds after the first turn emits `turn.completed`.

In that timeout path, `codex exec` skips `turn.failed`, writes an item with `severity: "warning"`, and exits with status 1.
A script that drops warnings loses the reason for the failure.

Passing `--output-schema` to enforce a final JSON shape or resuming from Plan mode disables automatic goal continuation.
In the interactive TUI, `0.178.0` adds standalone `/goal` input and a `/persistent` toggle for eligible chats, separate from non-interactive `codex exec`.


# New 0.178.0 Events and What They Omit

Comparing [exec\_events.rs](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/exec/src/exec_events.rs#L117-L155) between `0.177.1` and `0.178.0` shows four new item types and two expanded types.
I pointed both versions at a local mock server returning the same response sequence, requesting an image read via `view_image` and a failing `exec_command` that exits with code 7.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Item type</th>
<th scope="col" class="org-left">0.177.1 behavior</th>
<th scope="col" class="org-left">0.178.0 behavior</th>
<th scope="col" class="org-left">Included and omitted fields</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">tool_call</td>
<td class="org-left">Not emitted</td>
<td class="org-left">Added</td>
<td class="org-left">Emits tool name; omits arguments and output</td>
</tr>

<tr>
<td class="org-left">function_call_output</td>
<td class="org-left">Not emitted</td>
<td class="org-left">Added</td>
<td class="org-left">Existing tool-output item newly streamed in 0.178.0</td>
</tr>

<tr>
<td class="org-left">hook_prompt</td>
<td class="org-left">Not emitted</td>
<td class="org-left">Added</td>
<td class="org-left">Marks occurrence; omits prompt body</td>
</tr>

<tr>
<td class="org-left">sub_agent_activity</td>
<td class="org-left">Not emitted</td>
<td class="org-left">Added</td>
<td class="org-left">Emits activity kind; omits child thread ID</td>
</tr>

<tr>
<td class="org-left">collab_tool_call</td>
<td class="org-left">4 tools, 3 statuses</td>
<td class="org-left">8 tools, adds interrupted</td>
<td class="org-left">Emits sender and receiver thread IDs and agent states</td>
</tr>

<tr>
<td class="org-left">error item</td>
<td class="org-left">No severity field</td>
<td class="org-left">Adds warning severity</td>
<td class="org-left">Distinguishes warnings from model rerouted notices</td>
</tr>
</tbody>
</table>

In the mock comparison, `view_image` produced zero JSONL lines in `0.177.1` and two `tool_call` lines (started and completed) in `0.178.0`.
For `exec_command`, `0.177.1` emitted a failed `command_execution` with exit code 7, whereas `0.178.0` emitted a single completed `tool_call` line that hid both the failure and exit code 7.

Across the three live traces, I observed `tool_call`, `sub_agent_activity`, and `severity: "warning"`.

Three details matter when you write a parser for these logs.

First, started and completed events do not always form pairs.
Dedicated internal events such as `view_image` produce both `item.started` and `item.completed` for `tool_call`.

Raw tool calls outside dedicated events split across [raw\_tool\_event](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/exec/src/event_processor_with_jsonl_output.rs#L387-L478) and [end-of-turn flushing](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/exec/src/event_processor_with_jsonl_output.rs#L712-L720).
Code Mode's `exec` invokes other tools from inside `exec` and emits both started and completed events.
Other raw calls can emit a single completed line when output arrives, or a single `item.started` line at turn end if no output arrives.

Because `ThreadEvent` carries neither timestamps nor parent call IDs, line order alone cannot reconstruct call trees or elapsed durations.

Second, sensitive data exposure varies by item type.
Generic `tool_call` items omit arguments and output, while `command_execution` commands and aggregated output, `mcp_tool_call` arguments and results, and `web_search` queries and results can appear in the JSONL stream.

Third, packaging layout affects runtime behavior.
Running the standalone `codex-x86_64-unknown-linux-musl` binary without a sibling `codex-code-mode-host` binary disables Code Mode and emits a warning event.

In setups that bundle static musl binaries by hand, such as [my NixOS and Home Manager setup for Claude Code and Codex CLI](/blog/2026/baa5a7), place `codex-code-mode-host` in the same directory as `codex`.

Line 17 of `live-0.178.0` also contained the joined string `"tool":"collaborationspawn_agent"`.
[ToolName's Display implementation](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/codex-rs/protocol/src/tool_name.rs#L54-L61) concatenates the namespace prefix and tool name without a separator, so parsers should treat tool names as opaque strings instead of splitting them.


# Preserving the CLI Exit Code and Extracting Failed Operations

The JSONL stream omits the CLI exit code.
In CI, save standard output and standard error, write the CLI exit code to a separate file, and run `jq` to extract failed, declined, and interrupted operations with line numbers.

```bash
rc=0
codex exec --json "$prompt" >run.jsonl 2>run.stderr || rc=$?
printf '%s\n' "$rc" >run.exit
jq -c 'select(.type == "item.completed" and
              (.item.type | IN("command_execution", "file_change",
                              "mcp_tool_call", "collab_tool_call")) and
              (.item.status | IN("failed", "declined", "interrupted")))
       | [input_line_number, .item.type, .item.status, .item.exit_code]' \
  run.jsonl || exit 2
exit "$rc"
```

Running this `jq` filter across the three live traces returns `[15,"command_execution","failed",null]` from `live-0.178.0` and zero lines from the other two.
This wrapper prints failed operations and still exits with the CLI exit code (0 in that trace), so if you want CI to fail on any failed operation, write the `jq` output to a file and exit non-zero when that file is non-empty.

Cases such as `live-0.178.0-missing-host`, where a host startup warning prevents commands from running, also produce zero `failed` items.
Zero matches do not confirm task completion, so run your own test and build steps in CI after `codex exec` finishes.

In addition, [the TypeScript SDK's run method](https://github.com/openai/codex/blob/1009efd55b938f3e7c7e04d2ca19e4e54b2d389d/sdk/typescript/src/thread.ts#L106-L149) sums `usage` across multiple turns.
To track per-turn token usage or catch a goal wait timeout after the first `turn.completed`, consume the event stream through to the end.


# Existing Viewers and Verification Scope

If you want a browser GUI for local JSONL files, [PixelPaw Codex Trace](https://github.com/PixelPaw-Labs/codex-trace), [codex-viewer](https://github.com/nogataka/codex-viewer), [Unquote](https://unquote.xingkaixin.me/agent-log-viewer/), and [Simon Willison's Timeline Viewer](https://tools.simonwillison.net/codex-timeline) handle `rollout-*.jsonl` session logs.
For `ThreadEvent` streams from `codex exec --json`, [Traceplain](https://traceplain.zakgov.com/codex-exec-jsonl-viewer) opens the format in the browser.

The three live traces did not trigger `hook_prompt` or `function_call_output` against the live API, so the behavior of those two items comes from reading the `0.178.0` source code and tests.
For binary and bundle size measurements of the OpenAI and Anthropic SDKs across Go, TypeScript, and Rust, see [OpenAI and Anthropic SDK Bloat](/blog/2026/27eaa8).

