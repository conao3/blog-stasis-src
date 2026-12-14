Title: MELPAのパッケージページにHomepageリンクが追加
Date: 2020-05-27
Updated: 2020-05-27
Tags: emacs melpa package-management emacs-lisp oss-contribution elpa emms emacs-devel mailing-list open-source packaging


MELPAの公式がツイートしてた。

<blockquote class="twitter-tweet"><p lang="en" dir="ltr">We changed the MELPA website&#39;s package pages so that &quot;Homepage&quot; links go to the URL named in the package&#39;s Homepage or URL header, instead of directly to the source code. Hope that helps you explore more conveniently!</p>&mdash; MELPA (@melpa&#95;emacs) <a href="https://twitter.com/melpa&#95;emacs/status/1265125454282801153?ref&#95;src=twsrc%5Etfw">May 26, 2020</a></blockquote> <script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>

どうやらこの [コミット](https://github.com/melpa/melpa/commit/02163bf1d920d076f927803796b0f86e3f13ef9b) らしい。この [issue](https://github.com/melpa/melpa/issues/6914) が引用されています。
さらにこの [ML](https://lists.gnu.org/archive/html/emacs-devel/2020-05/msg02470.html) の投稿がリンクされている。投稿者は [Emms](https://www.gnu.org/software/emms/) のメンテナであるYoniさん。

<div class="github-card" data-repo="melpa/melpa"><a href="https://github.com/melpa/melpa"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>melpa/<strong>melpa</strong></span></span><span class="github-card-description">Recipes and build machinery for the biggest Emacs package repo</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #c065db"></span>Emacs Lisp</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

ポイントは以下。

    What the MEPLA people are doing that I don't like:
    
        * Never communicate with the developers of the Emms in any way.
    
        * Omit many files that come with Emms.
    
        * Associate Emms with several Emms extensions that live only on
          MELPA and that we, the Emms developers, have never heard
          about. This would give anyone accessing Emms via MELPA that those
          extensions are somehow a part of Emms, when they are not.
    
          Maybe those extensions are good, in which case I would love for
          the developers to contact us, the Emms developers. But Maybe those
          extensions are bad, don't work, are out of date, or connect with
          non-free services.
    
        * Not even linking to the Emms home page
          (https://www.gnu.org/software/emms/).

    Ideas for improvement:
    
        * Encourage people to speak to the developers of a project before
          packaging it.
    
        * Find a way of packaging a project as-is. For instance, Emms could
          be distributed as is, and the M/ELPA software could simply point
          at where Emms keeps its .el files for Emacs to find. This is
          instead of how I see ELPA working now, which is to force the
          software through a kind of a sieve (I think ELPA calls it a
          recipe) where only a select few files come out the other end.
    
          Emms doesn't need a recipe; it already comes organized and
          packaged for working with Emacs.
    
          It makes me think of taking bread, crumbling it up, the mushing
          those crumbs back together to re-form a new loaf of bread.

この投稿を受けて、MELPAにHomepageリンクの追加が提案されました。

![img](../../../../resources/public/img/cbf3fd-0afef58e-178d-4706-9fea-89841b6d8958.png)

このようにHomepageというボタンが追加されました。

ただ、、MLは個人的にあまり使いたくない。。

そもそも [量が膨大](https://lists.gnu.org/archive/html/emacs-devel/2020-05/threads.html) すぎるし、この量をさばくUIもない。
本家の開発に参加したいのは山々なのですが、本質とは関係ないところで敷居を高くしている気がします。

