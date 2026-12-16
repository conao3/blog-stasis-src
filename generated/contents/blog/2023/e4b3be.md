Title: AstroでKaTeXを使いたいぞという話
Date: 2023-03-25
Updated: 2023-03-25
Tags: astro ast blog katex remark rehype math markdown mdx static-site typescript javascript



# はじめに

Webで数式組版をしたい場合、MathJaxを使うというのが常識でしたが、前回のhugoブログを作った時点でKaTeXの方が速くて良いぞという話になっていました。
今回の [Astroブログ](/blog/2023/b81579) でもどうにか数式を表示したいということで、さくっと調べてみたのですが、あまり情勢は変わってないようだったので、KaTeXを導入することにします。

<div class="github-card" data-repo="KaTeX/KaTeX"><a href="https://github.com/KaTeX/KaTeX"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>KaTeX/<strong>KaTeX</strong></span></span><span class="github-card-description">Fast math typesetting for the web.</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3178c6"></span>TypeScript</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>


# Remark / Rehype

AstroはMarkdownをHTMLにレンダリングする際、Remark/Rehypeを利用しているようです。(ref: [MarkdownとMDXの設定](https://docs.astro.build/ja/guides/markdown-content/#markdown%E3%81%A8mdx%E3%81%AE%E8%A8%AD%E5%AE%9A))

Remark/Rehypeの関係は掴み辛いですが、「[Introduction to unified](https://unifiedjs.com/learn/guide/introduction-to-unified/)」や「[Remarkで広げるMarkdownの世界](https://vivliostyle.github.io/vivliostyle_doc/ja/vivliostyle-user-group-vol2/spring-raining/index.html)」が分かりやすかったので紹介します。

こんな感じの理解をしてます。

-   `unist` というASTがあり、それの特化として `mdast` や `hast` 、 `nlcst` (なぜ `tast` にしなかった。。) がある。
-   `*-parse` で `unist` に変換する。
-   `*-stringify` で `unist` をそのフォーマットの文字列に変換する。

さらに

-   `unist` から `unist` に変換する `transform` を挟むことができ、ここにプラグインを刺す
-   `unist` 同士の変換を `remark-rehype` や `rehype-remark` で行う

![img](../../../../resources/public/img/e4b3be-5cb9fde7-5834-4f66-b254-c1a6a2f78fac.png)

この一連の流れが `unified` エコシステムで整理されています。
うーん。きれいですね。すばらしい。


# remark-math / rehype-katexの導入

[remark-math](https://unifiedjs.com/explore/package/remark-math/) と [rehype-katex](https://unifiedjs.com/explore/package/rehype-katex/) を導入します。

`remark-math` がマークダウン中の `$C_L$` のような数式をmdast上で変換し、
`rehype-katex` がhast上でKaTeXを使うように変換します。

Astroでは書き下しませんが、READMEの例が分かりやすかったので引用します。

```ts
import {read} from 'to-vfile'
import {unified} from 'unified'
import remarkParse from 'remark-parse'
import remarkMath from 'remark-math'
import remarkRehype from 'remark-rehype'
import rehypeKatex from 'rehype-katex'
import rehypeStringify from 'rehype-stringify'

const file = await unified()
  .use(remarkParse)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeKatex)
  .use(rehypeStringify)
  .process(await read('example.md'))

console.log(String(file))
```

マークダウンの文字列をmdastに変換して、mdastでmathを変換して、hastに変換して、hastでkatexを変換して、htmlに変換しているのが分かります。


# Astroでの設定


## astro.config.mjsに追加

Astroから使えるようにするには `astro.config.mjs` に以下のように設定します。

```diff
 import { defineConfig } from 'astro/config';
 import mdx from '@astrojs/mdx';
 import sitemap from '@astrojs/sitemap';
+import remarkMath from 'remark-math';
+import rehypeKatex from 'rehype-katex';

 import react from "@astrojs/react";

 export default defineConfig({
   site: 'https://a.conao3.com',
   integrations: [mdx(), sitemap(), react()],
+  markdown: {
+    remarkPlugins: [remarkMath],
+    rehypePlugins: [rehypeKatex],
+  }
 });
```


## CSSの追加

[KaTeXのページ](https://katex.org/docs/browser.html) からCSSのタグをコピーして良い感じのところに貼り付けます。
私はいろいろ面倒だったので、 `src/component/BaseHeader.astro` に貼り付けて全ページで読み込まれるようにしました。

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.4/dist/katex.min.css" integrity="sha384-vKruj+a13U8yHIkAyGgK1J3ArTLzrFGBbBc0tDp4ad/EyewESeXE/Iv67Aj8gKZ0" crossorigin="anonymous">
```


# 動作確認

`$C_L$` は <span class="math" data-tex="Q19M"></span> のようにレンダリングされます。

ブロックスタイルはこんな感じ。

```md
$$
\frac{1}{\pi} = \frac{2\sqrt{2}}{99^2}
                \sum_{n=0}^\infty
                \frac{(4n)!}{(4^n n!)^4}
                \frac{1103 + 26390n}{99^{4n}}
$$
```

<span class="math display" data-tex="ClxmcmFjezF9e1xwaX0gPSBcZnJhY3syXHNxcnR7Mn19ezk5XjJ9CiAgICAgICAgICAgICAgICBcc3VtX3tuPTB9XlxpbmZ0eQogICAgICAgICAgICAgICAgXGZyYWN7KDRuKSF9eyg0Xm4gbiEpXjR9CiAgICAgICAgICAgICAgICBcZnJhY3sxMTAzICsgMjYzOTBufXs5OV57NG59fQo="></span>

ちゃんと動いてそう。すばら。


# まとめ

想像以上に簡単にできた。remark/rehypeというプロジェクトを知れたのも良かった。どんどん使っていきたい。

記事ごとレイアウトを指定すると良いという記事もあったが、多分それは記事のタイトルとか記事の抜粋で
別のページに出たときに壊れる気がするので、今回は全ページで読み込むようにした。

rehype-katexが <span class="math" data-tex="XEthVGVY"></span> にレンダリングしているので、おそらくその時だけCSSを追加するようにできると最適化されて良さそう。


# 参考

-   [Render Math in Astro Markdown Pages with KaTeX](https://ileumas.com/writing/2022/03/astro-math-katex/)

