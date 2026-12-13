Title: Claude CodeとCodex CLIの実運用設定とフックと権限の使い分け
Date: 2026-12-13 18:30
Updated: 2026-12-13 18:30
Draft: true
Tags: ai-agent claude-code codex cli mcp


端末で動くAIコーディングエージェントとしてClaude CodeとCodex CLIを併用していると、権限の考え方やフックの仕組みが違うため、片方だけの設定ではもう一方で制限が働きません。
たとえば禁止したいコマンドをClaude Codeのフックだけに書いておくと、Codex CLIへ切り替えたときに止められずに実行されてしまいます。

この記事では手元で運用しているClaude Code 2.1.337とCodex CLI 0.177.1の設定をもとに、権限モデルの違いとフックやルールの共有方法、作業の性質に応じた使い分けをまとめます。
なおNixOSとHome Manager上でのバイナリ導入や複数アカウント管理は [NixOSとHome ManagerでClaude CodeとCodex CLIを宣言的に管理する](/blog/2026/a2aa98) に書いているため、ここではOSを問わず使える設定と運用に絞ります。

![img](../../../../resources/public/img/de43bc-claude-codex-comparison.svg)


# 設定ファイルと権限モデルの違い

Claude CodeとCodex CLIはどちらもローカルのリポジトリを読み書きしてコマンドを実行しますが、操作を制限する仕組みの置き場所が異なります。
設定ファイルの形式や権限制御の単位を並べると、併用するときに揃えるべき境界が見えてきます。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">項目</th>
<th scope="col" class="org-left">Claude Code</th>
<th scope="col" class="org-left">Codex CLI</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">主な設定ファイル</td>
<td class="org-left"><code>~/.claude/settings.json</code></td>
<td class="org-left"><code>~/.codex/config.toml</code></td>
</tr>

<tr>
<td class="org-left">プロジェクト指示</td>
<td class="org-left"><code>CLAUDE.md</code></td>
<td class="org-left"><code>AGENTS.md</code></td>
</tr>

<tr>
<td class="org-left">権限制御の軸</td>
<td class="org-left">ツールと引数の許可表と実行モード</td>
<td class="org-left">OSサンドボックスと承認ポリシーの2軸</td>
</tr>

<tr>
<td class="org-left">コマンド禁止の標準機能</td>
<td class="org-left"><code>permissions.deny</code> と <code>PreToolUse</code></td>
<td class="org-left"><code>rules/*.rules</code> と <code>PreToolUse</code></td>
</tr>

<tr>
<td class="org-left">MCP設定のキー</td>
<td class="org-left"><code>mcpServers</code></td>
<td class="org-left"><code>mcp_servers</code></td>
</tr>

<tr>
<td class="org-left">非対話実行</td>
<td class="org-left"><code>claude -p</code></td>
<td class="org-left"><code>codex exec</code> と <code>codex review</code></td>
</tr>
</tbody>
</table>

Claude Codeは [Permissionsドキュメント](https://code.claude.com/docs/en/permissions) にある `allow` 、 `ask` 、 `deny` のルールと `defaultMode` で権限を決めます。
`Bash(git push *)` のようにツール名と引数パターンを組み合わせられるので、特定の操作だけを止めたい場面に向いています。

普段使いの最小の設定は次の形です。
項目は [settings.jsonの仕様](https://code.claude.com/docs/en/settings) に沿って選んでいます。

```json
{
  "permissions": {
    "defaultMode": "acceptEdits",
    "deny": [
      "Bash(git push --force*)",
      "Bash(rm -rf /*)"
    ]
  },
  "env": {
    "CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR": "1",
    "BASH_DEFAULT_TIMEOUT_MS": "300000"
  },
  "attribution": {
    "commit": "",
    "pr": "",
    "sessionUrl": false
  }
}
```

この設定ではファイル編集を自動承認しつつ、強制pushのように履歴を壊すコマンドは拒否ルールで止めます。
作業ディレクトリをコマンドごとにリセットせず維持する環境変数と、commitやPRへ自動で付く署名トレーラーを消す設定も入れておくと、普段のgit運用とぶつかりにくくなります。

一方でCodex CLIは [Securityガイド](https://developers.openai.com/codex/security) にあるとおり、コマンドを実行するOSサンドボックスの強さと人間へ承認を求めるタイミングを2つの設定へ分けています。
`sandbox_mode` で `read-only` 、 `workspace-write` 、 `danger-full-access` から選び、 `approval_policy` で `on-request` か `never` を指定します。

`config.toml` の最小の設定は次のとおりです。
各キーは [Config Reference](https://developers.openai.com/codex/config-reference) に定義されています。

```toml
sandbox_mode = "workspace-write"
approval_policy = "on-request"
model_reasoning_effort = "medium"

tui.status_line = [
  "thread-title",
  "model-with-reasoning",
  "context-remaining",
  "current-dir",
]
```

さらに `codex -p <名前>` を渡すと `~/.codex/<名前>.config.toml` を重ねられるので、推論強度や外部モデルプロバイダを用途ごとに切り替えられます。
同じ作業ディレクトリでも普段は `workspace-write` で動かし、調査やレビューだけ `--sandbox read-only` を指定すれば書き込みをOSレベルで防げます。


# 禁止コマンドはCodexの.rulesと共通PreToolUseフックで止める

ルール文書へ禁止事項を書いておくだけでは、長いセッションの後半でエージェントがうっかり禁止コマンドを呼ぶことがあります。
たとえば [gh-lookoutの記事](/blog/2026/bc0993) で取り上げたように、 `gh run watch` はAPI制限を消費しやすいため `gh lookout wait` へ置き換えたい場面があります。

コマンドの先頭一致で止めるだけなら、Codex CLIの [Rules機能](https://developers.openai.com/codex/rules) で `~/.codex/rules/ci.rules` にStarlark形式で書くのが手軽です。

```python
prefix_rule(
    pattern = ["gh", "run", "watch"],
    decision = "forbidden",
    justification = "Use `gh lookout wait <owner>/<repo> <sha>` instead of `gh run watch`.",
)

prefix_rule(
    pattern = ["gh", "pr", "checks", "--watch"],
    decision = "forbidden",
    justification = "Use `gh lookout wait <owner>/<repo> <sha>` instead of `gh pr checks --watch`.",
)
```

書いたルールは `codex execpolicy check` で検証できます。
禁止したコマンドと通常のコマンドを通すと、次のようにJSONで判定結果が返ります。

```sh
$ codex execpolicy check --pretty --rules ~/.codex/rules/ci.rules \
  -- gh run watch 12345
{
  "matchedRules": [
    {
      "prefixRuleMatch": {
        "matchedPrefix": [
          "gh",
          "run",
          "watch"
        ],
        "decision": "forbidden",
        "justification": "Use `gh lookout wait <owner>/<repo> <sha>` instead of `gh run watch`."
      }
    }
  ],
  "decision": "forbidden"
}

$ codex execpolicy check --pretty --rules ~/.codex/rules/ci.rules \
  -- gh run list
{
  "matchedRules": []
}
```

ただ先頭一致だけでは `git push && gh run watch` のように複合コマンドの後半へ紛れた呼び出しや、ファイルの中身を検査する用途までは拾えません。
そこで複合コマンドやファイル内容の検査には、両CLIの `PreToolUse` フックへ共通のシェルスクリプトを登録します。

両CLIの `PreToolUse` は [Claude CodeのHooksドキュメント](https://code.claude.com/docs/en/hooks) と [Codex CLIのHooksドキュメント](https://developers.openai.com/codex/hooks) にあるとおり共通の入出力で動きます。
標準入力へ `tool_name` と `tool_input` を含むJSONが渡され、終了コード2と標準エラー出力の理由で実行を止められます。

次の1本を両CLIのフックへ登録します。

```sh
#!/usr/bin/env bash
set -euo pipefail
command="$(jq -r '.tool_input.command // empty')"
if printf '%s\n' "$command" \
  | grep -Eq '(^|[;&|(`]|\$\()[[:space:]]*gh[[:space:]]+(run[[:space:]]+watch|pr[[:space:]]+checks[^;&|]*--watch)([[:space:]]|$)'; then
  echo 'Use `gh lookout wait <owner>/<repo> <sha>` instead of `gh run watch`.' >&2
  exit 2
fi
```

標準入力へJSONを渡して動きを確かめると、複合コマンドの後半に書かれた `gh run watch` でも終了コード2で止まり、 `gh run list` は終了コード0で終わります。

```sh
$ printf '{"tool_name":"Bash","tool_input":{"command":"git push && gh run watch 12345"}}\n' \
  | ./block-gh-watch.sh; echo "exit=$?"
Use `gh lookout wait <owner>/<repo> <sha>` instead of `gh run watch`.
exit=2

$ printf '{"tool_name":"Bash","tool_input":{"command":"gh run list"}}\n' \
  | ./block-gh-watch.sh; echo "exit=$?"
exit=0
```

Claude Codeは `settings.json` の `hooks.PreToolUse` に登録したスクリプトをすぐ実行しますが、Codex CLIは非管理フックの定義ハッシュを信頼するまでスキップします。
フックを書き換えたら対話画面で再信頼するか、自動実行環境に限って `--dangerously-bypass-hook-trust` を付けます。


# ルール文書とMCPとステータス行を揃える

日々の作業で2つのCLIを行き来するとき、ルール文書やMCPサーバーが別々に管理されているとすぐに内容がずれます。
私はプロジェクトの指示ファイル、MCP定義、ステータス表示の3点を最初に揃えています。

プロジェクトの規約はCodex CLIが読む `AGENTS.md` にまとめています。
Claude Code側では [Memoryドキュメント](https://code.claude.com/docs/en/memory) の `@` インポート記法で `CLAUDE.md` へ `@AGENTS.md` と1行だけ書くか、シンボリックリンクを張って共有できます。

リポジトリ固有のコマンドや制約は [AGENTS.mdガイド](https://developers.openai.com/codex/guides/agents-md) に沿って短い箇条書きへ絞っておくと、コンテキストを圧迫しません。

Claude Codeでは `SessionStart` フックも使えるため、セッション開始時に必ず読んでほしいセクションの案内やリポジトリの正規化パスを短い1行で出力して渡しています。
毎回プロンプトへ同じ前提を貼り直す手間がなくなり、新しいセッションでも最初から手順どおりに動きます。

MCPサーバーはClaude CodeがJSONの `mcpServers` を使い、Codex CLIがTOMLの `mcp_servers` を使います。
書式は違いますが接続先URLと認証ヘッダの構成は同じなので、平文トークンを設定ファイルへ直書きせず環境変数か外部ファイルから読む形に統一しておくと安全です。

ステータス行の表示も揃えています。
Codex CLIは先の `config.toml` のように `tui.status_line` へ項目名を並べるだけで済みます。

Claude Codeは `settings.json` の `statusLine` へ標準入力のJSONを整形するスクリプトを渡します。

```sh
#!/usr/bin/env bash
set -euo pipefail
input="$(cat)"
model="$(printf '%s' "$input" | jq -r '.model.display_name // empty')"
used="$(printf '%s' "$input" | jq -r '.context_window.used_percentage // empty')"
dir="$(printf '%s' "$input" | jq -r '.workspace.current_dir // .cwd // empty')"
printf '%s (%s%%) | %s\n' "$model" "${used:-0}" "$(basename "$dir")"
```

ダミーのJSONを渡すと次の1行が出ます。

```sh
$ printf '{"model":{"display_name":"Opus"},"context_window":{"used_percentage":34},"workspace":{"current_dir":"/home/user/repo"}}\n' \
  | ./statusline.sh
Opus (34%) | repo
```


# 作業の性質に応じた使い分けと実運用の境界

2つのCLIはどちらもコードを書いてテストを実行できますが、標準コマンドの設計に合わせて役割を分けると迷わなくなります。

-   複数ファイルにまたがる設計と反復実装ではClaude Codeを主に使っています。 `--worktree` でブランチごとの作業ツリーをすぐ作れるうえ、 `Write|Edit` への `PreToolUse` フックで保存直前にフォーマッタや規約検査を挟めるからです。
-   独立した差分レビューや非対話バッチではCodex CLIを主に使っています。 `codex review --uncommitted` や `codex review --base main` で作業中の差分だけを別視点から見直せ、 `codex exec` に `--sandbox read-only` を添えれば読み取り専用の調査タスクを安全に実行できます。
-   スクリプトやCIから機械的に結果を拾いたいときは、Claude Codeの `claude -p --output-format json` とCodex CLIの `codex exec` を使い分けています。

2つのCLIを併用するときは、権限を外す条件とフックの差分、設定の更新追従に気を付けています。

-   `bypassPermissions` や `danger-full-access` のように権限確認とサンドボックスを外す設定は、誤操作を防げないため外部サンドボックスやgitでの復元手段、明確な禁止フックと組で使います。
-   共通フックはツール名の表記やマッチャーの正規表現が細部で異なるため、たとえばCodex CLIの `^Bash$` とClaude Codeの `Bash` の差を吸収して標準入力のテストで動きを確認します。
-   どちらのCLIも設定項目やフック仕様の更新が速いため、Codex CLIの `--strict-config` や両CLIの `doctor` サブコマンドで定期的に設定の整合性を確かめると不具合に早く気付けます。


# おわりに

ツール単位の許可表とOSサンドボックスという権限モデルの違いを押さえ、 `AGENTS.md` と共通の `PreToolUse` フックを揃えれば設定の二重管理を防げます。
まずは `CLAUDE.md` から `@AGENTS.md` を読み込むところと、普段うっかり実行しがちなコマンドを1つ禁止フックへ移すところから試してみてください。

