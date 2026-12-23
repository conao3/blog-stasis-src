Title: Leanの論文をaiXivに投稿した
Date: 2026-11-04 14:43
Updated: 2026-11-04 14:43
Tags: lean paper formal-verification ai-agent lean-ritsuryo japanese-law aixiv tax claude-code llm cli latex
Summary: Lean 4で書いたlean-ritsuryoの論文を、AIを使った数学研究のアーカイブaiXivへ投稿した記録。送るもの、CLIでの投稿手順、セッションの記録を添付しない方法、審査と改訂の流れを紹介します。


[Leanで書く証明付きの日付と税計算](/blog/2026/5499a8) で紹介したlean-ritsuryoについて、英語の論文を書いてaiXivに投稿しました。
論文は [aiXiv:2611.00464](https://aixiv.online/abs/2611.00464) で読めて、ページにはタイトルと著者のほか、AIの関与の区分のAI-derivedなどが出ます。

<div class="github-card" data-repo="conao3/lean-ritsuryo"><a href="https://github.com/conao3/lean-ritsuryo"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-ritsuryo</strong></span></span><span class="github-card-description">Japanese statutory period computations (民法 期間計算, 年齢計算, 祝日) in Lean 4 with proofs on the shipped functions, and the ritsuryo CLI</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/bfc7fe-aixiv-abs.png)


# 招待のメール

きっかけはaiXivの運営から届いた1通のメールで、件名は "Your result on Lean 4 verified Japanese statutory period and tax computations: an invitation to publish on aiXiv.online" でした。

宛先はリポジトリのコミットに記録したメールアドレスで、本文の末尾にもそう書いてあったので、aiXivの運営はGitHubで公開された結果を見つけて投稿を勧めるメールを送っているようです。

本文によれば、投稿するにはアカウントを作って、エージェントに結果をアップロードさせるだけです。
手で投稿する画面もあるのですが、エージェントから投稿すると結果に至るまでのセッションの記録も共有されてあとの研究の役に立つという理由で、運営はエージェントからの投稿を勧めています。


# aiXivとは

[aiXiv](https://aixiv.online) はAIを使った数学の研究を載せるオープンアーカイブで、Manifold AI Inc.が運営しています。
名前は似ていますが、arXivとは関係がありません。

[規約](https://aixiv.online/terms) と [投稿の案内](https://aixiv.online/llms.txt) には、次のことが書かれています。

-   載せるのは `math.*` の数学と、理論・数理物理の研究だけ
-   論文は必須で、公開リポジトリ、エージェントのセッションの記録、AIを使った工程のメモを添えられる
-   投稿は受け付けた時点でUTCの時刻とSHA-256が付いて公開され、削除の依頼は受け付けない
-   一覧に載るのは審査を通ってからで、審査は研究としての寄与、主張の論証、参考文献の実在などを見る

lean-ritsuryoは法令の計算をLean 4で書いたもので、数学の研究とは言いにくい内容です。
それでも、Lean 4で検証した [実行可能なチェッカーの論文](https://aixiv.online/abs/2610.03288) が数理論理学の `math.LO` に載っていたので、同じ分野で出すことにしました。


# 送るもの

aiXivに送ったのは次の4つです。

-   論文: LaTeXで書いた9ページの英語の論文。サーバーがpdfLaTeXでコンパイルし直す
-   リポジトリ: <https://github.com/conao3/lean-ritsuryo>
-   AIの関与の申告: 人が命題を決め、モデルが証明を書き、人が確かめる `ai-derived` の区分
-   工程のメモ: 条文の範囲と読み方を誰が決め、コードと証明と論文を誰が書いたか

lean-ritsuryoのコードと証明、論文の本文はClaude Codeが書いていて、私は扱う条文と条文の読み方、証明する性質を決めました。
申告にはこの分担をそのまま書いています。

論文の参考文献はCrossrefとarXivの書誌情報で実在を確かめてから載せ、書誌情報で確かめられない巻やページは書きませんでした。


# セッションは添付しない

投稿のCLIの `npx aixiv@latest publish` は、投稿するディレクトリで動かしたエージェントのセッションファイルを既定で添付します。
ところがサーバーがセッションファイルから消すのはAPIキーとトークン、ファイルパスの中のユーザー名、メールアドレス、IPアドレスだけです。
Claude Codeのセッションファイルには、エージェントが読み込んだ個人用のメモやほかのリポジトリでの作業の内容も入ってしまいます。

そこで `--no-sessions` を付けて、セッションを添付せずに投稿しました。
実行する前に `https://aixiv.online/cli/aixiv.js` をダウンロードして読み、 `--no-sessions` を付けたときはセッションファイルを読まずに添付の処理を飛ばすことも確かめてあります。

CLIから投稿するときは、まず `aixiv login` が出すリンクをブラウザで開いて承認します。
続けて `publish` に `--dry-run` を付けて実行すると、論文は公開されず、サーバーがLaTeXをコンパイルして読み取ったタイトル、著者、要旨だけが返ってきます。

要旨はそのままページに出るので、 `\emph` や自前のマクロは使わないほうがよいです。


# 審査のnotes

投稿して約12分後に審査が終わり、一覧に載りました。

審査の結果には直すことを求める `changes_to_make` とnotesの欄があり、 `changes_to_make` はなかったものの、notesに本文の直し候補が4点付いていました。

-   年末年始の繰り下げの例で、1月4日が土日や祝日に当たるとさらに先へ延びることが書かれていない
-   祝日の検査が比べる行に特別法の休日を含まないことが書かれておらず、検査の所要時間が2か所で食い違って見える
-   利子税の根拠に国税通則法 第64条が抜けている
-   1872年の改暦の法令の種別が正確でない

短い時間で審査が終わったうえに、指摘がどれも直したほうがよい箇所を突いていたので驚きました。

指摘に沿って直したところ、次の節の経緯で第2版が公開されました。
第2版にもnotesが3点付き、うち1点は祝日法 第3条の第2項と第3項の改正の経過をまとめすぎているという指摘だったので、この3点も直して第3版を出しました。


# 改訂の公開と `--dry-run`

第2版を出す前に、直した内容を確かめるつもりでClaude Codeが `--new-version` と `--dry-run` を付けて `publish` を実行したところ、第2版がそのまま公開されてしまいました。

CLIのv0.4.1では、 `publish` に `--new-version` を付けると、 `--dry-run` を付けても新しいバージョンが公開されます。
端末から実行していないときや、 `--json` か `--yes` を付けたときは公開する前の確認も出ず、aiXivは公開した版の削除を受け付けないので、第2版は取り消せません。

改訂を出す前に確かめたいときは、 `--new-version` を付けずに `aixiv publish <dir> --dry-run` を実行すれば、新しいバージョンを公開せずに、コンパイルの結果とLaTeXから読み取ったタイトル、著者、要旨を確かめられます。


# おわりに

aiXivでは、投稿した論文に時刻とハッシュの付いた記録が残り、審査の結果には具体的な直し候補が付きます。
Claude Codeと書いた [論文](https://aixiv.online/abs/2611.00464) と [lean-ritsuryoのリポジトリ](https://github.com/conao3/lean-ritsuryo) のように、AIを使って書いたコードと証明をまとめる先として使えました。

