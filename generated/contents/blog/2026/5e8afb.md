Title: Seven fun new features in Emacs 28, shown in screenshots
Date: 2026-11-27 22:55
Updated: 2026-11-27 22:55
Lang: en
Original: /blog/2026/664e4a
Tags: emacs release-notes emacs-28 emacs-lisp init-el tutorial keybinding completion emoji cheat-sheet color-theme performance
Summary: Seven practical features from Emacs 28 shown in Emacs 28.2 screenshots, covering vertical minibuffer completions, annotations, repeat keys, and quick docs.


I picked seven new features from the Emacs 28 NEWS that you notice the moment you use them, and this post shows each one in a screenshot of Emacs 28.2.
Most of them make plain `emacs -Q` easier to drive, such as `fido-vertical-mode`, which lists minibuffer completions vertically, and `repeat-mode`, which lets you type `C-x o o o`.

The NEWS lives in [etc/NEWS.28](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28) and runs to 3,981 lines.
I took every screenshot in Emacs 28.2 started with `emacs -Q`, and I include the code for each feature that needs a setting.

<div class="github-card" data-repo="emacs-mirror/emacs"><a href="https://github.com/emacs-mirror/emacs"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>emacs-mirror/<strong>emacs</strong></span></span><span class="github-card-description">Mirror of GNU Emacs</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #c065db"></span>Emacs Lisp</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# List minibuffer completions vertically

With [fido-vertical-mode](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L1587) on, minibuffer completion candidates appear in a vertical list under your input.
It matches candidates that contain the typed characters in order, so `list-b` also finds `list-abbrevs`.

```emacs-lisp
(fido-vertical-mode 1)
```

![img](../../../../resources/public/img/664e4a-fido-vertical.png)

The `1/7` at the start says the first of seven candidates is selected.
As `(C-x C-b)` next to `list-buffers` shows, [M-x completion shows key bindings](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L218), so you pick up the keys of the commands you use often.


# Add the kind and the first doc line to completions

Set [completions-detailed](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L224) to `t`, and the completion list of commands such as `C-h o` shows the kind of each candidate and the first line of its documentation.

```emacs-lisp
(setq completions-detailed t)
```

![img](../../../../resources/public/img/664e4a-completions-detailed.png)

The screenshot shows the list for `C-h o find-file- TAB`.
The `c`, `f` and `u` on the left mark commands, functions and user options, so you can compare `find-file-text` with `find-file-literally` without opening their documentation.


# Repeat a key without its prefix

With [repeat-mode](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L2818) on, you can type `C-x o o` instead of `C-x o C-x o`, and `C-x u u` instead of `C-x u C-x u`.

```emacs-lisp
(repeat-mode 1)
```

![img](../../../../resources/public/img/664e4a-repeat.png)

Here I split the frame into two windows and typed `C-x { { { {`, which narrowed the right window four times.
`Repeat with ^, }, {, v` in the echo area lists the keys you can keep pressing, and any other key ends the repetition.


# Browse functions by topic, with examples and results

[shortdoc](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L236) is a cheat sheet that lists functions by topic, such as strings or lists, each with examples and their results.
Open it with `M-x shortdoc-display-group` and a topic, or with the button in a `*Help*` buffer.

![img](../../../../resources/public/img/664e4a-shortdoc.png)

The screenshot shows the `string` group, where `(string-pad "foo" 5)` is listed with its result `"foo  "`.
When you cannot remember the name of a function, you can find it from what you want to do.


# Pick from the kill ring and paste

Press `M-y` when the previous command was not a yank, and you can [choose an earlier kill in the minibuffer with completion](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L953).

![img](../../../../resources/public/img/664e4a-m-y.png)

I put four strings into the kill ring and typed `M-y TAB`, and the `*Completions*` buffer lists all four.


# Compile Emacs Lisp to native code

When Emacs is configured with `--with-native-compilation`, it uses libgccjit to [compile Emacs Lisp to native code](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L65).
The Lisp code of Emacs itself becomes native code, and packages are compiled in the background after they are loaded.

![img](../../../../resources/public/img/664e4a-native.png)

`C-h f find-file` says `native-compiled Lisp function`, so this Emacs runs the native code of `find-file`.
`(native-comp-available-p)` tells you whether your Emacs supports it.


# Open a context menu with a right click

With [context-menu-mode](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L242) on, a right click in a buffer opens a menu that fits the place you clicked.

```emacs-lisp
(context-menu-mode 1)
```

![img](../../../../resources/public/img/664e4a-context-menu.png)

In a Python file, the menu has `Find Definition`, `Find References` and a `Python` submenu in addition to pasting and selecting.


# Other changes worth a look

-   [Emoji support](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L176) has improved, and emoji sequences such as skin tones and flags display as one glyph.
-   The themes [modus-operandi and modus-vivendi](https://github.com/emacs-mirror/emacs/blob/emacs-31.1/etc/NEWS.28#L2843) are now part of Emacs.


# New features from Emacs 27 to the development version

I wrote one post in the same format for each Emacs release from 27 to the development version.

-   [Fun new features in the Emacs development version, shown in screenshots](/blog/2026/4d4a52)
-   [Seven fun new features in Emacs 31, shown in screenshots](/blog/2026/26ed0f)
-   [Seven fun new features in Emacs 30, shown in screenshots](/blog/2026/516114)
-   [Seven fun new features in Emacs 29, shown in screenshots](/blog/2026/9e936f)
-   [Seven fun new features in Emacs 27, shown in screenshots](/blog/2026/5265b1)

