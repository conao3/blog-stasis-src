Title: Run Claude Code and Codex CLI on NixOS Without nix-ld
Date: 2026-12-08 00:04
Updated: 2026-12-29 12:57
Lang: en
Original: /blog/2026/a2aa98
Tags: nix home-manager ai-agent claude-code codex nix-agents linux mcp security dotfiles cli tutorial
Summary: Declarative NixOS and Home Manager setup for Claude Code and Codex CLI without nix-ld: autoPatchelf, musl binary, writable configs, and runtime fixes.


Claude Code and Codex CLI fail on NixOS when upstream binaries miss the dynamic linker, Codex spawns a background daemon from `/nix/store`, or the CLIs rewrite read-only config files.
This setup keeps `programs.nix-ld` off by using an `autoPatchelf` Claude Code flake, the official musl Codex binary with a `--no-daemon` wrapper, and [conao3/nix-agents](https://github.com/conao3/nix-agents) on Home Manager.

This guide covers package choices, NixOS runtime workarounds, and config management based on Claude Code 2.1.337 and Codex CLI 0.167.2 running on NixOS unstable with Home Manager.
For running an Emacs daemon on NixOS, see [emacsclient on NixOS: run Emacs as a server with services.emacs](/blog/2026/7d3afe).
For a look at Nix design limits I hit in another project, see [vug on Nix: Three Walls Building an Environment Manager](/blog/2026/126d56).

<div class="github-card" data-repo="conao3/nix-agents"><a href="https://github.com/conao3/nix-agents"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>nix-agents</strong></span></span><span class="github-card-description">home-manager module for running coding agents (Claude Code, Codex, pi, cursor-agent) as multiple instances</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #7e7eff"></span>Nix</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# Choosing packages and handling dynamic linking

On NixOS without `programs.nix-ld`, `/lib64/ld-linux-x86-64.so.2` points to `stub-ld`, which prints an explanation and exits immediately rather than acting as a real glibc dynamic linker.
Because of that, unpatched upstream binaries from vendor installers and built-in auto-updaters fail to start.

You can avoid enabling `programs.nix-ld` system-wide by picking packages built for the Nix store.

![img](../../../../resources/public/img/baa5a7-nixos-agents-architecture.svg)

Four packaging paths trade off dynamic linking, release lag, and build time.

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Source</th>
<th scope="col" class="org-left">Dynamic linking</th>
<th scope="col" class="org-left">Update speed and build time</th>
<th scope="col" class="org-left">Best fit</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><code>nixpkgs-unstable</code></td>
<td class="org-left"><code>autoPatchelfHook</code> or source build</td>
<td class="org-left">Stable, lags a few days behind upstream</td>
<td class="org-left">Minimal flake inputs</td>
</tr>

<tr>
<td class="org-left"><a href="https://github.com/ryoppippi/nix-claude-code">ryoppippi/nix-claude-code</a></td>
<td class="org-left"><code>autoPatchelfHook</code> and <code>dontStrip = true</code></td>
<td class="org-left">Tracks upstream releases fast, no local build</td>
<td class="org-left">Staying current on Claude Code</td>
</tr>

<tr>
<td class="org-left"><a href="https://github.com/numtide/llm-agents.nix">numtide/llm-agents.nix</a></td>
<td class="org-left">Handled per package with a binary cache</td>
<td class="org-left">Updates several agent CLIs together</td>
<td class="org-left">Installing multiple agents at once</td>
</tr>

<tr>
<td class="org-left">Official musl archive</td>
<td class="org-left">Static binary, no patching needed</td>
<td class="org-left">Pins an exact version with no build</td>
<td class="org-left">Pinning Codex CLI on Linux</td>
</tr>
</tbody>
</table>

I use `ryoppippi/nix-claude-code` for Claude Code and pull the official musl release tarball for Codex CLI on `x86_64-linux`.
On macOS and other systems, my derivation falls back to `numtide/llm-agents.nix`.


## Using an autoPatchelf flake for Claude Code

The [package.nix](https://github.com/ryoppippi/nix-claude-code/blob/e49d9b4d6b48217ee087c7bb665035c4bf3143c0/package.nix) in `ryoppippi/nix-claude-code` runs `autoPatchelfHook` on the upstream binary and rewrites its dynamic linker path to glibc inside the Nix store.
It sets `dontStrip = true` so the embedded Bun runtime stays intact, and wraps the binary with `DISABLE_AUTOUPDATER=1` and `DISABLE_INSTALLATION_CHECKS=1`.

Running `file` and `ldd` on the installed binary shows it pointing at glibc in `/nix/store` instead of a system loader.

```sh
$ file /nix/store/rfk0fj0xl1gi6hv2p2fg0v10mjr4nm5n-claude-2.1.337/bin/.claude-wrapped \
  | sed 's/, /,\n  /g'
/nix/store/rfk0fj0xl1gi6hv2p2fg0v10mjr4nm5n-claude-2.1.337/bin/.claude-wrapped: ELF 64-bit LSB executable,
  x86-64,
  version 1 (SYSV),
  dynamically linked,
  interpreter /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/ld-linux-x86-64.so.2,
  for GNU/Linux 3.2.0,
  BuildID[sha1]=f23f6c3eadc87d8ebfeed1e74033bf3a1a55394c,
  not stripped

$ ldd /nix/store/rfk0fj0xl1gi6hv2p2fg0v10mjr4nm5n-claude-2.1.337/bin/.claude-wrapped
        linux-vdso.so.1 (0x000072aa7b56f000)
        librt.so.1 => /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/librt.so.1 (0x000072aa7b562000)
        libc.so.6 => /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/libc.so.6 (0x000072aa7b200000)
        /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/ld-linux-x86-64.so.2 => /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib64/ld-linux-x86-64.so.2 (0x000072aa7b571000)
        libpthread.so.0 => /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/libpthread.so.0 (0x000072aa7b55d000)
        libdl.so.2 => /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/libdl.so.2 (0x000072aa7b558000)
        libm.so.6 => /nix/store/754mnxiiif3q5jm5qvczm0a0d50bp9zf-glibc-2.44-57/lib/libm.so.6 (0x000072aa7b435000)
```

Day-to-day Claude Code runs without `programs.nix-ld` and hits no missing shared-library errors.
If you need features that download unpatched Linux binaries at runtime, the same flake exports `claude-fhs`, which wraps Claude Code in `buildFHSEnv`.


## Using the official static musl binary for Codex CLI

Codex CLI is a Rust binary, so building it from source via `nixpkgs` or an external flake takes a long compile on a cache miss.
The official [openai/codex](https://github.com/openai/codex) releases include a static musl tarball, so on `x86_64-linux` I unpack it in a short derivation.

```nix
{ lib, stdenvNoCC, fetchurl, fallbackPackage }:
if stdenvNoCC.hostPlatform.system != "x86_64-linux" then
  fallbackPackage
else
  stdenvNoCC.mkDerivation {
    pname = "codex-release";
    version = "0.167.2";
    src = fetchurl {
      url = "https://github.com/openai/codex/releases/download/rust-v0.167.2/codex-package-x86_64-unknown-linux-musl.tar.gz";
      sha256 = "3d77be1748d35a4bb0e7f8752cde3b11890c63338e8c599f01eafa4a59e17b3d";
    };
    sourceRoot = ".";
    dontConfigure = true;
    dontBuild = true;
    dontStrip = true;
    installPhase = ''
      runHook preInstall
      mkdir -p "$out"
      cp -a bin codex-package.json codex-path codex-resources "$out/"
      runHook postInstall
    '';
    doInstallCheck = true;
    installCheckPhase = ''
      "$out/bin/codex" --version | grep -F '0.167.2'
    '';
  }
```

Checking the unpacked `codex` binary with `file` and `ldd` confirms it links no shared libraries.

```sh
$ file /nix/store/4glgkla8m45h27ilx76bb4v237ccymlg-codex-release-0.167.2/bin/codex \
  | sed 's/, /,\n  /g'
/nix/store/4glgkla8m45h27ilx76bb4v237ccymlg-codex-release-0.167.2/bin/codex: ELF 64-bit LSB pie executable,
  x86-64,
  version 1 (SYSV),
  static-pie linked,
  stripped

$ ldd /nix/store/4glgkla8m45h27ilx76bb4v237ccymlg-codex-release-0.167.2/bin/codex
        statically linked
```

Setting `inputs.nixpkgs.follows = "nixpkgs";` across flake inputs avoids duplicate evaluations and mismatched libraries.
My `flake.nix` adds an assertion that stops evaluation if any input carries a different nixpkgs `outPath`.

```nix
mismatchedNixpkgs = builtins.filter (
  name:
  name != "self"
  && inputs.${name} ? inputs.nixpkgs
  && inputs.${name}.inputs.nixpkgs.outPath != inputs.nixpkgs.outPath
) (builtins.attrNames inputs);
```


# Common NixOS runtime snags and fixes

Getting the binaries to launch leaves four runtime snags on NixOS and Home Manager.
I work around them with thin wrappers and explicit config values.


## Disabling the background server for interactive Codex sessions

The Codex CLI interactive TUI tries to launch a shared background server by default, which fails when you unpack the official release archive into `/nix/store`.
The `codex` package in `numtide/llm-agents.nix` patches the daemon for the Nix store, whereas the official musl binary needs `--no-daemon`.

Only interactive runs, `resume`, and `fork` accept `--no-daemon`, and passing it to `codex exec --no-daemon` exits with `unexpected argument '--no-daemon' found`.
A thin wrapper injects `--no-daemon` for interactive runs, `resume`, and `fork`, and leaves `exec` and other subcommands untouched.

```nix
pkgs.writeShellScript "codex-no-daemon" ''
  real=${codexPackage}/bin/codex
  case "''${1-}" in
    "" | -*) exec "$real" --no-daemon "$@" ;;
    resume | fork)
      sub=$1
      shift
      exec "$real" "$sub" --no-daemon "$@"
      ;;
    *) exec "$real" "$@" ;;
  esac
''
```


## Pinning the tool execution shell to bash

Using zsh as your login shell can break bash-syntax commands and shell initialization triggered by an agent.
I set `CLAUDE_CODE_SHELL = "${pkgs.bashInteractive}/bin/bash";` inside `env` in Claude Code's `settings.json`, and point Codex CLI's `developer_instructions` in `config.toml` to that exact Nix store path.


## Voice input dependencies and telemetry settings

Claude Code's `/voice` command invokes `rec` to record audio, so it stays unavailable unless `home.packages` includes `pkgs.sox`.
Setting `DISABLE_TELEMETRY = "1"` under `env` in `settings.json` also stops GrowthBook feature gate fetches, which turns gated features off by default.

To disable telemetry without disabling feature gates, I leave `DISABLE_TELEMETRY` empty and set `CLAUDE_CODE_ENABLE_TELEMETRY` to `"0"` and `DISABLE_ERROR_REPORTING` to `"1"`.


## Computing Codex hook trusted\_hash in Nix

Codex CLI skips command hooks in `config.toml` unless `hooks.state` contains the SHA-256 hash of the normalized hook definition.
Updating that hash by hand drifts whenever you edit a hook, so Nix computes it with `builtins.hashString` during evaluation and writes it into `config.toml`.

```nix
agentModelHookGroup = {
  matcher = "^Bash$";
  hooks = [
    {
      type = "command";
      command = "${myHookScript}";
      timeout = 10;
      async = false;
    }
  ];
};
agentModelHookHash =
  "sha256:"
  + builtins.hashString "sha256" (
    builtins.toJSON (agentModelHookGroup // { event_name = "pre_tool_use"; })
  );
```


# Managing mutable config files and MCP with Home Manager

Claude Code rewrites `settings.json` and `.claude.json` on startup and during sessions, and Codex CLI does the same to `config.toml`.
Linking those files into `/nix/store` with `home.file` makes them read-only, which causes write errors when either CLI saves account state or updates settings.

Home Manager's built-in [programs.claude-code](https://github.com/nix-community/home-manager/blob/b477e688fdb29844e805cc87dd2417875fbdb853/modules/programs/claude-code/options.nix) and [programs.codex](https://github.com/nix-community/home-manager/blob/b477e688fdb29844e805cc87dd2417875fbdb853/modules/programs/codex/options.nix) modules now offer `mutableSettings = true` and `enableMcpIntegration`.
For a single account, enabling `mutableSettings = true` on the built-in modules is the fastest starting point.

Those built-in modules assume one config directory per user and do not manage account state inside Claude Code's `.claude.json`.
I want separate profiles for multiple accounts, one shared MCP server list across both CLIs, and per-key control over overwrites and deletions, so I use [conao3/nix-agents](https://github.com/conao3/nix-agents).

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">Requirement</th>
<th scope="col" class="org-left">Built-in Home Manager modules</th>
<th scope="col" class="org-left"><code>conao3/nix-agents</code></th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Merging config files</td>
<td class="org-left">Supported via <code>mutableSettings = true</code></td>
<td class="org-left">Key-level merging by default with conflict logs</td>
</tr>

<tr>
<td class="org-left">Multiple accounts</td>
<td class="org-left">Single config directory</td>
<td class="org-left">Per-instance wrappers and config directories</td>
</tr>

<tr>
<td class="org-left">Sharing rules and history</td>
<td class="org-left">Manual setup</td>
<td class="org-left"><code>share.enable</code> and <code>share.exclude</code> split credentials out</td>
</tr>

<tr>
<td class="org-left">Shared MCP definitions</td>
<td class="org-left">Integrated through <code>programs.mcp</code></td>
<td class="org-left">Renders <code>programs.agents.mcpServers</code> to each CLI format</td>
</tr>

<tr>
<td class="org-left">Auth token handling</td>
<td class="org-left">Managed per config file</td>
<td class="org-left">Reads outside <code>/nix/store</code> via <code>bearerTokenEnvVar</code> and <code>bearerTokenFile</code></td>
</tr>
</tbody>
</table>

Declaring Claude Code and Codex CLI side by side in `nix-agents` looks like this.

```nix
{ pkgs, inputs, system, agentsLib, ... }:
let
  codexPackage = pkgs.callPackage ./pkgs/codex.nix {
    fallbackPackage = inputs.llm-agents.packages.${system}.codex;
  };
in
{
  programs.agents = {
    enable = true;
    instructions = ./AGENTS.md;

    types.claude = {
      package = inputs.nix-claude-code.packages.${system}.default;
      envVar = "CLAUDE_CONFIG_DIR";
      homeDir = ".claude";
      instructionsFile = "CLAUDE.md";
      share = {
        enable = true;
        exclude = [
          ".claude.json"
          ".claude.json.tmp"
          ".claude.json.*"
          ".credentials.json"
        ];
      };
      mcp = {
        format = "claude";
        key = "mcpServers";
        files = [ "settings.json" ".claude.json" ];
      };
      files."settings.json".settings = {
        theme = "dark";
        env.CLAUDE_CODE_SHELL = agentsLib.force "${pkgs.bashInteractive}/bin/bash";
      };
    };

    types.codex = {
      package = codexPackage;
      envVar = "CODEX_HOME";
      homeDir = ".codex";
      share = {
        enable = true;
        exclude = [ "auth.json" ];
      };
      mcp = {
        format = "codex";
        key = "mcp_servers";
        files = [ "config.toml" ];
      };
      files."config.toml".settings.model_reasoning_effort = "medium";
    };

    instances = {
      "claude.personal" = { };
      "claude.work" = { };
      "codex.personal" = { };
    };

    mcpServers.example = {
      url = "https://mcp.example.com/mcp";
      bearerTokenFile = "~/.config/example/token";
    };
  };
}
```

Running `home-manager switch` puts wrappers such as `claude.personal` and `codex.personal` on `PATH`, each exporting its own config-directory variable before launching the CLI.
Passing tokens through `bearerTokenFile` writes only the file path into `/nix/store`, keeping plaintext secrets out of the store.

Generating `statusLine` and hook scripts with `pkgs.writeShellScript` also pins `jq` and `coreutils` inside those scripts to Nix store paths.
If a manual edit conflicts with a declared key, `nix-agents` keeps the current value and logs a warning line; wrap a key in `agentsLib.force` to overwrite it on each switch.


# Limits of this setup

This setup manages the CLI binaries and their config files, leaving three boundaries outside it.

-   Claude Code and Codex CLI release new versions often, so you still need to bump flake inputs and update the official musl tarball version and hash.
-   Plugins or helper tools that download unpatched Linux binaries at runtime still fail in a pure Nix store environment, so those workloads need `claude-fhs` or `buildFHSEnv`.
-   Electron apps like Claude Desktop and Codex Desktop have separate desktop dependencies, so I manage them apart from the CLIs with `buildFHSEnv` and dedicated flake modules.


# Conclusion

Running Claude Code and Codex CLI on NixOS and Home Manager stays reliable when packages handle dynamic linking, thin wrappers cover shell and background-server quirks, and key-level merging manages the config files each CLI rewrites.
Start with `mutableSettings = true` in Home Manager's `programs.claude-code` and `programs.codex`, then look at [nix-agents](https://github.com/conao3/nix-agents) once you need multiple accounts or shared MCP definitions.
For parsing `codex exec --json` exit codes and events reliably in CI, see [Codex CLI 0.178.0 in CI](/blog/2026/d1eb2e).
For the broader setup across harnesses, subscriptions, and Modal GPUs, see [My 2026 LLM Setup](/blog/2026/7cb0d1).

