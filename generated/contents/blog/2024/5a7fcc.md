Title: Hello Stasis
Date: 2024-12-21
Updated: 2024-12-21
Tags: clojure blog stasis release blog-stasis-src


私はconao3.comを持っていて、どうせ何回ブログを作っても飽きるので初めからサブドメインで用意するようにしています。
今までのブログはこんな感じ。

-   **<https://conao3.com>:** 2020/05~ hugo製
-   **<https://a.conao3.com>:** 2023/03~ astro製
-   **<https://s.conao3.com>:** 2024/12~ stasis製

このブログは [stasis](https://github.com/magnars/stasis) から生成されています。
stasisはClojureの静的ブログ生成ライブラリで、主張がほとんどない薄いフレームワークです。

descriptionには「Some Clojure functions for creating static websites.」とあります。
その説明通り、提供されているのは単なる関数なので、それを自分で組み合わせてオレオレフレームワークを作ろうぜという世界観です。

ソースは [conao3/blog-stasis-src](https://github.com/conao3/blog-stasis-src) においてあります。
ひとまずこんなところで。

