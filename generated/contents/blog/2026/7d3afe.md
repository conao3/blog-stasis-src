Title: emacsclient on NixOS: run Emacs as a server with services.emacs
Date: 2026-11-27 19:03
Updated: 2026-11-27 19:03
Lang: en
Original: /blog/2026/26583e
Tags: emacs nix tutorial emacsclient nixpkgs linux cli shell nixos systemd qemu
Summary: Run Emacs as a background server on NixOS with services.emacs and edit shell files in the running instance via emacsclient, covering setup and key options.


As an Emacs user, you sometimes want to edit a file from the shell in the Emacs instance that is already running, and emacsclient lets you do that.
This post sets up emacsclient on NixOS with services.emacs.

You keep Emacs running as a server, and emacsclient connects to it as a client and opens the file at once.
For running coding agents on the same NixOS and Home Manager setup without `nix-ld`, see [Run Claude Code and Codex CLI on NixOS Without nix-ld](/blog/2026/baa5a7).

ref: [nixpkgs/nixos/modules/services/editors/emacs.md at master / NixOS/nixpkgs / GitHub](https://github.com/NixOS/nixpkgs/blob/master/nixos/modules/services/editors/emacs.md)

<div class="github-card" data-repo="NixOS/nixpkgs"><a href="https://github.com/NixOS/nixpkgs"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>NixOS/<strong>nixpkgs</strong></span></span><span class="github-card-description">Nix Packages collection &amp; NixOS</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #7e7eff"></span>Nix</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# How emacsclient works

Emacs supports a server/client model.
Started the usual way, Emacs runs as a standalone process, but in server mode it stays resident in the background.

The emacsclient command then connects to the running Emacs server and opens files in a new frame or buffer.


# Test environment

So that you can try this without NixOS, I set up a Nix flake that boots a NixOS VM on QEMU.
If you already use NixOS, add the settings to your own `configuration.nix` instead.

The VM has a minimal Xfce desktop, which is enough to try the server and client features of Emacs.

flake.nix

```nix
{
  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }: {
    nixosConfigurations.minimal-vm = nixpkgs.lib.nixosSystem {
      system = "x86_64-linux";
      modules = [ ./configuration.nix ];
    };

    packages.x86_64-linux.default = self.nixosConfigurations.minimal-vm.config.system.build.vm;
  };
}
```

configuration.nix

```nix
{ modulesPath, pkgs, ... }: {
  imports = [ (modulesPath + "/virtualisation/qemu-vm.nix") ];

  system.stateVersion = "24.11";

  users.users.demo = {
    isNormalUser = true;
    extraGroups = [ "wheel" ];
    initialPassword = "demo";
  };

  services.xserver.enable = true;
  services.xserver.desktopManager.xfce.enable = true;
  services.xserver.desktopManager.xfce.enableScreensaver = false;

  environment.systemPackages = with pkgs; [ git ];
}
```

With these two files in place, this command boots the VM.

```shell
QEMU_OPTS="-m 8192 -smp 4" nix run
```

![img](../../../../resources/public/img/42afe4e0-4c5c-0b43-1d32-56bbbcc695ab.png)

From here on, you make your changes in configuration.nix.


# Configuration

Enabling `services.emacs` starts the Emacs server when the user logs in.

configuration.nix

```nix
{
  services.emacs = {
    enable = true;
    defaultEditor = true;
  };
}
```

NixOS turns this setting into the [systemd user service](https://github.com/NixOS/nixpkgs/blob/2786a2a72088ecf32aea5b3ec52099e6a7cff78f/nixos/modules/services/editors/emacs.nix#L68-L89) `emacs`, which runs `emacs --fg-daemon` when you log in to the desktop.

Setting `defaultEditor` as well points `EDITOR` at emacsclient, so programs that use `EDITOR` open files in emacsclient without any setup of their own.

The option only sets an environment variable, so if you let `e` run `EDITOR`, `e something.txt` opens the file.

```nix
{
  environment.shellAliases = {
    e = "$EDITOR";
  };
}
```


## services.emacs options

`services.emacs` has a few more useful options.


### package

This option selects the Emacs package to use.
The default is `pkgs.emacs`, and you can also set emacs-nox, emacs-pgtk, or an Emacs package you customized yourself.

```nix
{
  services.emacs = {
    enable = true;
    package = pkgs.emacs-pgtk;
  };
}
```


# Usage


## After login

The Emacs server starts when you log in to the desktop, so emacsclient can open a new frame right away.
Earlier you made `e` an alias for `$EDITOR`, so running `e` alone opens a new frame.
Add `&` so the command doesn't block the shell.

```shell
e &
```

You can also run `emacsclient -c` yourself.

```shell
emacsclient -c &
```

![img](../../../../resources/public/img/471b70d6-8461-e881-8367-ce86c4246ad3.png)


## Opening a file

In the same way, `e something.txt` opens a file.
To give control back to the shell, press `C-x #` and tell Emacs you have finished editing.

```shell
e something.txt
```


## Main emacsclient options


### -c (`--create-frame`)

Creates a new frame and opens the file in it.

```shell
e -c file.txt
```


### -t (`--tty`)

Opens Emacs inside the terminal.

```shell
e -t file.txt
```


### -n (`--no-wait`)

Gives control back to the shell as soon as the file opens.
By default emacsclient waits until you finish editing, and with this option it opens the file in the background.

```shell
e -n file.txt
```


## Checking the server status

Use `systemctl` to check that the Emacs server is running.

```shell
systemctl --user status emacs
```

To restart the server by hand:

```shell
systemctl --user restart emacs
```


## Troubleshooting


### The server doesn't start

Check the log first.

```shell
journalctl --user -u emacs
```

In most cases, an error in your Emacs init file (init.el) causes this.
Start Emacs the usual way, fix the configuration, and then restart the server.


### Several servers are running

If several Emacs servers end up running for some reason, these commands stop all of them.

```shell
systemctl --user stop emacs
pkill -u $USER emacs
```

Then start the server again.

```shell
systemctl --user start emacs
```


### Sharing the clipboard

To use text you copied in the QEMU VM on the host as well, use the GTK backend of QEMU.

Add `-display gtk` to QEMU\_OPTS when you boot the VM:

```shell
QEMU_OPTS="-m 8192 -smp 4 -display gtk" nix run
```

Text you copy inside the VM then shows up in the clipboard of the host.


### tips

It's fun to look at what this configuration sets up.

Check the systemd unit file:

```shell
systemctl --user cat emacs
```

Check the value of the EDITOR environment variable:

```shell
$ echo $EDITOR
emacseditor

$ which $EDITOR
/run/current-system/sw/bin/emacseditor

$ cat $(which $EDITOR)
#!/nix/store/lw117lsr8d585xs63kx5k233impyrq7q-bash-5.3p3/bin/bash
if [ -z "$1" ]; then
  exec /nix/store/3gh804i02baai4yvn4vz99hs4ncvxjdd-emacs-30.2/bin/emacsclient --create-frame --alternate-editor /nix/store/3gh804i02baai4yvn4vz99hs4ncvxjdd-emacs-30.2/bin/emacs
else
  exec /nix/store/3gh804i02baai4yvn4vz99hs4ncvxjdd-emacs-30.2/bin/emacsclient --alternate-editor /nix/store/3gh804i02baai4yvn4vz99hs4ncvxjdd-emacs-30.2/bin/emacs "$@"
fi
```

You can see that `EDITOR` runs `emacseditor`, a small shell script that wraps `emacsclient`.


# Summary

With `services.emacs` on NixOS, setting up emacsclient takes little effort.
If you have wanted to use emacsclient but couldn't get the setup to work, give this a try.

