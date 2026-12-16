Title: Deckard FFmpegの実測と50コミットから読み解く、他ソフトウェアへ応用できる高速化と検証の手順
Date: 2026-12-15 20:17
Updated: 2026-12-15 20:17
Draft: true
Tags: ffmpeg deckard-ffmpeg c assembly avx2 simd performance benchmark differential-testing testing linux video


2026年12月14日、Tim Soretさんが自作の動画プレイヤーDeckard Player向けに最適化したFFmpeg 9.1のLGPL-2.1+フォーク [deckard-ffmpeg](https://github.com/timsoret/deckard-ffmpeg) を公開しました。
[公式の解説ページ](https://deckardplayer.com/ffmpeg/) には4K動画の初回起動が最大33.5倍、4K 10-bitのLanczosスケーリングが5.45倍、8K ProRes 4444が+57.4%という実測値が並び、公開直後のX投稿は35万回以上閲覧されています。

<div class="tweet-card"><a href="https://x.com/timsoret/status/2132552968234779038"><span class="tweet-card-header"><img class="tweet-card-avatar" src="/img/tweet-avatar-timsoret.jpg" alt=""><span class="tweet-card-author"><strong>Tim Soret</strong><span>@timsoret</span></span><svg class="tweet-card-logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></span><span class="tweet-card-text">To build @DeckardPlayer, the fastest video player in the world, I had to go to the metal and try the impossible: improving FFmpeg.</span><span class="tweet-card-text">FFmpeg is one of the most battle-hardened, heavily optimized codebases in software history, used for every video platform, supporting hundreds of millions of people every day.</span><span class="tweet-card-text">Yet it turns out, it could still be pushed dramatically further across demuxers, hardware pools, AV1 seeking, 8K ProRes, and 10/12-bit libswscale, beating even official BtbN GCC 16.2 builds 9 for 9 on libswscale while staying bit-exact.</span><span class="tweet-card-text">In a few days, we made FFmpeg 9.1:</span><span class="tweet-card-text">– Up to 28× faster to open 4K video</span><span class="tweet-card-text">– Up to 2.8× faster to seek 4K &amp; 8K AV1</span><span class="tweet-card-text">– +50% to 2.5× faster on 8K 12-bit ProRes 4444 (the heavier the film grain, the bigger the win)</span><span class="tweet-card-text">– Up to 5× faster on 4K 10-bit scaling</span><span class="tweet-card-text">– Plus 3 real bugs caught &amp; fixed in official FFmpeg 9.1 (including silent chroma corruption &amp; a memory overrun)</span><span class="tweet-card-text">Bit-exact. Zero regressions. Open source today, with a 1-command benchmark on real public footage so you can verify it on your own CPU. This is what's possible now.</span><span class="tweet-card-text">This is Deckard FFmpeg, our optimized version, and definitive proof that human code is not the gold standard anymore.</span><span class="tweet-card-text">https://deckardplayer.com/ffmpeg/</span><time class="tweet-card-time" datetime="2026-12-14T14:07:03-0500">2026-12-14 14:07</time></a></div>

こうした高速化と不具合発見の報告を見ると、同じ進め方を自分のソフトウェアへ応用するには何から手を付ければよいかが気になります。
そこで同一GCCと非PGOのLinux x86\_64環境でFFmpeg 9.1本体と並べて実装差を確かめたうえで、50コミットの履歴と公開された [RESEARCH.md](https://github.com/timsoret/deckard-ffmpeg/blob/da19b2f4c9/RESEARCH.md) の却下済み仮説ログから他のプロジェクトへ持ち帰れる4段階の進め方を整理しました。

<div class="github-card" data-repo="timsoret/deckard-ffmpeg"><a href="https://github.com/timsoret/deckard-ffmpeg"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>timsoret/<strong>deckard-ffmpeg</strong></span></span><span class="github-card-description">Performance-optimized, strictly LGPL-2.1+ fork of FFmpeg built for instant cold open, fast 4K AV1 scrubbing, and 8K ProRes playback.</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #555555"></span>C</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/9bfffd-overview.svg)


# 同一GCCと非PGOで確かめる実装差と環境差

公式ベンチマークはWindows上でLTOと実映像学習PGOを有効にしたMSVCビルドと汎用のBtbN GCCビルドの比較が中心です。
まずビルド条件の影響を取り除くため、FFmpeg 9.1のupstreamベース [0cad0744d7](https://github.com/timsoret/deckard-ffmpeg/commit/0cad0744d7) と [deckard-9.1-p4](https://github.com/timsoret/deckard-ffmpeg/releases/tag/deckard-9.1-p4) の [e9e2b0291d](https://github.com/timsoret/deckard-ffmpeg/commit/e9e2b0291d) をIntel Xeon 2.10 GHz 4コアとメモリ15 GiBの独立したLinux x86\_64環境で同一条件でビルドしました。

両ビルドとも [ci.yml](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/.github/workflows/ci.yml) の `linux-x86_64` と同じ `--disable-everything` 構成を使い、GCC 13.3.0とNASM 2.16.01でPGOなしのままビルドしたところ、所要時間はFFmpeg 9.1本体が113秒、 `deckard-9.1-p4` が112秒でした。

入力には [run\_public\_bench.sh](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/bench/run_public_bench.sh) と同じ公開実映像からJellyfinの1080p AVC MP4と4K HEVC HDR10 MP4、FFmpeg FATEのDNxHR 12-bit MOV、および4K HEVCから切り出した実フレームと4K ProRes 422 HQを使いました。
各入力で1回のウォームアップ後に両ビルドを交互に5回測り、中央値を取りました。

![img](../../../../resources/public/img/9bfffd-bench-compare.svg)

非PGOのLinux GCCでもファイルを開く処理は最大9.5倍、 `libswscale` の4K 10-bit変換は2.3倍から2.7倍、DNxHRは1.6倍、ProResは1.1倍から1.2倍と短縮が確認できました。
デコード出力のSHA-256ハッシュはProRes、HEVC、DNxHRの3種すべてでFFmpeg 9.1本体と完全に一致しています。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">処理</th>
<th scope="col" class="org-left">FFmpeg 9.1</th>
<th scope="col" class="org-left">deckard-9.1-p4</th>
<th scope="col" class="org-left">倍率</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">Cold Open H.264 1080p MP4</td>
<td class="org-left">12.1 ms</td>
<td class="org-left">1.5 ms</td>
<td class="org-left">8.0倍</td>
</tr>

<tr>
<td class="org-left">Cold Open DNxHR 12-bit MOV</td>
<td class="org-left">10.7 ms</td>
<td class="org-left">1.1 ms</td>
<td class="org-left">9.5倍</td>
</tr>

<tr>
<td class="org-left">Cold Open 4K HEVC HDR10 MP4</td>
<td class="org-left">0.9 ms</td>
<td class="org-left">0.8 ms</td>
<td class="org-left">1.1倍</td>
</tr>

<tr>
<td class="org-left">4K 10-bitから1080p NV12 bilinear 30フレーム</td>
<td class="org-left">641.5 ms</td>
<td class="org-left">250.9 ms</td>
<td class="org-left">2.6倍</td>
</tr>

<tr>
<td class="org-left">4K 10-bitから1080p BGRA bicubic 全クロマ 30フレーム</td>
<td class="org-left">742.3 ms</td>
<td class="org-left">281.0 ms</td>
<td class="org-left">2.6倍</td>
</tr>

<tr>
<td class="org-left">4K 10-bitから1080p BGRA bicubic 半クロマ 30フレーム</td>
<td class="org-left">649.2 ms</td>
<td class="org-left">259.0 ms</td>
<td class="org-left">2.5倍</td>
</tr>

<tr>
<td class="org-left">4K 10-bitから1080p BGRA Lanczos 全クロマ 30フレーム</td>
<td class="org-left">715.6 ms</td>
<td class="org-left">305.3 ms</td>
<td class="org-left">2.3倍</td>
</tr>

<tr>
<td class="org-left">4K 10-bitから1080p P010LE bicubic 30フレーム</td>
<td class="org-left">726.7 ms</td>
<td class="org-left">270.7 ms</td>
<td class="org-left">2.7倍</td>
</tr>

<tr>
<td class="org-left">DNxHR 12-bit MOV デコード</td>
<td class="org-left">34.0 ms</td>
<td class="org-left">21.0 ms</td>
<td class="org-left">1.6倍</td>
</tr>

<tr>
<td class="org-left">4K ProRes 422 HQ 48フレーム デコード 並列</td>
<td class="org-left">692.2 ms</td>
<td class="org-left">607.9 ms</td>
<td class="org-left">1.1倍</td>
</tr>

<tr>
<td class="org-left">4K ProRes 422 HQ 48フレーム デコード 1スレッド</td>
<td class="org-left">1,287.6 ms</td>
<td class="org-left">1,052.0 ms</td>
<td class="org-left">1.2倍</td>
</tr>

<tr>
<td class="org-left">4K HEVC HDR10 120フレーム デコード 並列</td>
<td class="org-left">1,767.1 ms</td>
<td class="org-left">1,825.0 ms</td>
<td class="org-left">1.0倍</td>
</tr>

<tr>
<td class="org-left">4K HEVC HDR10 120フレーム デコード 1スレッド</td>
<td class="org-left">4,896.6 ms</td>
<td class="org-left">4,904.7 ms</td>
<td class="org-left">1.0倍</td>
</tr>
</tbody>
</table>

同じ環境でFFmpeg付属の `checkasm` を動かすと、FFmpeg 9.1本体で8,583件、 `deckard-9.1-p4` で追加したAVX2カーネル分を含む8,673件がすべて通過し、カーネル単体のサイクル数もすべて本体の最速経路を下回りました。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">checkasm カーネル</th>
<th scope="col" class="org-left">FFmpeg 9.1 最速</th>
<th scope="col" class="org-left">deckard-9.1-p4 AVX2</th>
<th scope="col" class="org-left">倍率</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left"><code>yuv2nv12cX_4_512_approximate</code></td>
<td class="org-left">1,096.1 cycles AVX2</td>
<td class="org-left">297.2 cycles</td>
<td class="org-left">3.7倍</td>
</tr>

<tr>
<td class="org-left"><code>yuv2yuvX_8_4_0_512_accurate</code></td>
<td class="org-left">324.1 cycles SSE4</td>
<td class="org-left">152.4 cycles</td>
<td class="org-left">2.1倍</td>
</tr>

<tr>
<td class="org-left"><code>hevc_idct_16x16_10</code></td>
<td class="org-left">521.3 cycles AVX</td>
<td class="org-left">259.5 cycles</td>
<td class="org-left">2.0倍</td>
</tr>

<tr>
<td class="org-left"><code>hevc_idct_32x32_10</code></td>
<td class="org-left">3,347.4 cycles AVX</td>
<td class="org-left">1,904.3 cycles</td>
<td class="org-left">1.8倍</td>
</tr>
</tbody>
</table>

4K HEVC HDR10のソフトウェアデコードでは、 [921b7a65ca](https://github.com/timsoret/deckard-ffmpeg/commit/921b7a65ca) の `hevc_idct` が単体で1.8倍から2.0倍速いのに、120フレーム全体では4,896.6 ms対4,904.7 msと差が出ませんでした。

Windows計測ではMSVCでCフォールバックしていたCABAC復号を [4b83a9b0a7](https://github.com/timsoret/deckard-ffmpeg/commit/4b83a9b0a7) の逆数テーブルで置き換えた分とPGOの寄与が大きく、HEVCが伸びています。
一方、もともとインラインアセンブリ版CABACが動くLinux GCCでは、IDCT短縮だけでは全体の中央値が動きませんでした。


# 他のソフトウェアへ応用する4段階の最適化手順

`deckard-ffmpeg` のコミット履歴と [RESEARCH.md](https://github.com/timsoret/deckard-ffmpeg/blob/da19b2f4c9/RESEARCH.md) を通して読むと、再現できる成果は検証ハーネスを先に置いて1仮説ずつ採否を決める反復手順から生まれています。

![img](../../../../resources/public/img/9bfffd-workflow.svg)


## 手順1 最適化の前に基準実装との一致検査と境界条件テストを組む

コードへ手を入れる前に、遅くても正しい基準実装の出力と最適化後の出力を1バイト単位で突き合わせるテストハーネスを用意します。
さらに空入力、極端な値、チャンクやSIMD幅の端数になるサイズをテストへ組み込みます。

Cや `unsafe` を含むコードではASanやバッファ末尾の番兵バイトを併用すると、範囲外アクセスや境界外書き込みを機械的に検出できます。

実際に `deckard-ffmpeg` の [bench\_swscale.cpp](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/bench/bench_swscale.cpp) にならい、出力行の末尾64バイトへ `0xA5` を埋めた小さなCハーネスで両ビルドの `libswscale` を比較すると、FFmpeg 9.1本体の `ff_yuv2nv12cX_avx2` にある既存不具合がそのまま再現しました。

```text
upstream FFmpeg 9.1 (0cad0744d7):
  68x32->34x16 const514 BILINEAR      Ydiff=0 UVdiff=112    OOB_Y=84 OOB_UV=98
  68x32->34x16 ramp     BILINEAR      Ydiff=0 UVdiff=56     OOB_Y=84 OOB_UV=98
  3840x2160->1920x1080 const514 BITEX Ydiff=0 UVdiff=517440 OOB_Y=0  OOB_UV=0

deckard-9.1-p4 (e9e2b0291d):
  68x32->34x16 const514 BILINEAR      Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
  68x32->34x16 ramp     BILINEAR      Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
  3840x2160->1920x1080 const514 BITEX Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
```

FFmpeg 9.1本体ではクロマ幅が8の倍数でない `34x16` の出力でUV面に112バイトの差分が生じ、行末の番兵領域にもY面84バイトとUV面98バイトの合計182バイトがはみ出しました。
本体のアセンブリが `punpcklwd` でUとVを交互に並べたあとに非インターリーブ順のディザを加えていた点と、端数を考慮せず16バイト単位で書き込んでいた点が原因でした。

公開実映像の4K 1フレームでも、本体はNV12 bilinearとBGRA bicubic半クロマの2種でAVX2と純CのSHA-256が食い違いましたが、 `deckard-9.1-p4` は全ケースで純Cと一致しました。

別のCやRustのプロジェクトへ持ち込む場合も、次のような最小構造を最初に1本書いておけば、以降の全変更でビット一致とメモリ境界を同じコマンドで確認できます。

```c
enum { PAD = 64 };
const uint8_t CANARY = 0xA5;

void verify_kernel(const uint8_t *in, size_t n) {
    uint8_t ref[MAX_OUT + PAD], opt[MAX_OUT + PAD];
    memset(ref, CANARY, sizeof(ref));
    memset(opt, CANARY, sizeof(opt));

    run_reference(in, n, ref);   /* 既存の単純な実装や -cpuflags 0 */
    run_optimized(in, n, opt);   /* 最適化版 */

    assert(memcmp(ref, opt, n) == 0);
    for (size_t i = n; i < n + PAD; i++) {
        assert(opt[i] == CANARY); /* 端数サイズでの境界外書き込みを検出 */
    }
}
```

`deckard-ffmpeg` では実装言語とABIを変えずに同じリポジトリ内で処理を差し替えたため、テストケースをゼロから用意する手間を抑えられました。
FFmpeg既存の `checkasm` 8,583件を移植なしでそのまま動かせたうえ、追加した検証コードも `bench_swscale.cpp` の302行、 [bench\_ffmpeg.cpp](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/bench/bench_ffmpeg.cpp) の1,104行、 [tests/checkasm/proresdsp.c](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/tests/checkasm/proresdsp.c) の72行にとどまりました。

自前ハーネスでも単体テストは決定論的ハッシュと端数サイズのループで入力を作り、E2Eは公開実映像を使い、正解はすべて変更前リビジョンや純C実装の出力から自動生成しています。
別言語へ書き換える場合でも、CLIやFFI経由で旧実装と新実装の出力を突き合わせる差分テストにすれば、期待値を手書きせずに同じ検証を組めます。


## 手順2 公開実データと交互計測でハーネス自体の誤りを直す

最適化で意外と見落としやすいのがベンチマーク自身のバグで、 `deckard-ffmpeg` の履歴でも実装と交互に計測側の修正が何度も入っています。

[c1a3df193e](https://github.com/timsoret/deckard-ffmpeg/commit/c1a3df193e) では非同期GPUキューの完了を待たずに測っていた見かけの短縮を修正し、 [096819f2d8](https://github.com/timsoret/deckard-ffmpeg/commit/096819f2d8) ではフラッシュ前の古いフレームが混ざる問題を取り除いてパリティを40ケースへ広げました。
さらに [a6fba76156](https://github.com/timsoret/deckard-ffmpeg/commit/a6fba76156) では合成クリップを廃止し、100%公開実映像へ差し替えています。

合成データや単純な乱数はエントロピーや分岐の偏りが実データと異なるため、実運用で負ける最適化を通してしまう恐れがあります。
あわせて今回のLinux HEVC実測のようにカーネル単体では2.0倍速くてもE2Eでは1.0倍にとどまる例もあるため、単体マイクロベンチと実データE2Eを必ず対で用意し、比較対象と最適化版を交互に5回測って中央値で判断する運用がぶれを防ぎます。


## 手順3 不要な仕事削除からPGOの順で回し、負けた仮説は即座に捨てる

`deckard-ffmpeg` で大きな倍率が出た順を整理すると、他のソフトウェアでも共通する着手順序が見えてきます。

1.  不要な仕事とシステムコールの削除では、 [f22117c895](https://github.com/timsoret/deckard-ffmpeg/commit/f22117c895) と [bbd3c87b16](https://github.com/timsoret/deckard-ffmpeg/commit/bbd3c87b16) で先頭フレームのデコードを省く `FF_CODEC_CAP_SKIP_FRAME_FILL_PARAM` を導入したCold OpenがH.264で8.0倍、DNxHRで9.5倍縮み、 [8f98b7baed](https://github.com/timsoret/deckard-ffmpeg/commit/8f98b7baed) はVP9でVulkan非使用時の不要なビットストリーム解析を止めています。
2.  メモリ確保、ゼロ埋め、ロック競合の削減では [95c4162d67](https://github.com/timsoret/deckard-ffmpeg/commit/95c4162d67) が8 KBのL1常駐スクラッチを再利用して8K ProRes 4444で1フレームあたり12.2 MBの `memset` を消し、 [229328f473](https://github.com/timsoret/deckard-ffmpeg/commit/229328f473) が待機スレッドがないときのロックと再開通知を省きました。
3.  ホットカーネルのSIMD広幅化と融合では、アルゴリズムと同期の無駄を削ったあとに [2e5de03bcb](https://github.com/timsoret/deckard-ffmpeg/commit/2e5de03bcb) や [037a1aa19c](https://github.com/timsoret/deckard-ffmpeg/commit/037a1aa19c) のように支配的な変換とIDCTへAVX2やNEONを投入します。
4.  最後のLTOとPGOのビルド最適化では、コード変更が落ち着いた段階でコンパイラの自動最適化を適用し、副作用も検査します。

実際 [cc960e6463](https://github.com/timsoret/deckard-ffmpeg/commit/cc960e6463) ではMSVCの積極PGOが54箇所の `av_always_inline` を展開して1関数のスタックフレームが1.01 MBへ膨らみスタックオーバーフローを起こしており、 `av_noinline` を付けて防いだ結果バイナリも294 KB縮みました。

もう1つ参考になるのが、 [RESEARCH.md](https://github.com/timsoret/deckard-ffmpeg/blob/da19b2f4c9/RESEARCH.md) に記録された「実測で却下した仮説」の一覧です。
机上では速く見える案でも、実映像と実CPUで負けたものは採用せず理由ごと捨てています。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<thead>
<tr>
<th scope="col" class="org-left">試した仮説</th>
<th scope="col" class="org-left">狙い</th>
<th scope="col" class="org-left">実測で起きた結果</th>
<th scope="col" class="org-left">判断</th>
</tr>
</thead>
<tbody>
<tr>
<td class="org-left">ProRes ACの9-bit統合LUT</td>
<td class="org-left">2段階復号を1回のL1テーブル引きへ短縮</td>
<td class="org-left">実映像の高エントロピーでヒット率50%から60%にとどまり分岐予測ミス増、15%悪化</td>
<td class="org-left">却下</td>
</tr>

<tr>
<td class="org-left">ProRes IDCTの非時間ストア <code>vmovntdq</code></td>
<td class="org-left">8K出力でのL3キャッシュ汚染を回避</td>
<td class="org-left">半キャッシュライン幅の書込がWrite Combining Bufferを圧迫、27%から34%悪化</td>
<td class="org-left">却下</td>
</tr>

<tr>
<td class="org-left"><code>file.c</code> の読込バッファ128 KiB化</td>
<td class="org-left">大容量ファイルのシステムコール削減</td>
<td class="org-left">ランダムヘッダシークで先読みが無駄になり0.9 ms悪化</td>
<td class="org-left">却下</td>
</tr>

<tr>
<td class="org-left">H.264 10-bit 16x16コピーのAVX2化</td>
<td class="org-left">32バイト単位のYMM転送で高速化</td>
<td class="org-left">小さな512バイト転送で <code>vzeroupper</code> 負荷が上回り11.0から13.4 cyclesへ悪化</td>
<td class="org-left">却下</td>
</tr>
</tbody>
</table>

AIエージェントへ高速化を任せると、こうした「理論上は速そうな案」を短時間で何本も書いてくれます。
そのまま積み上げるとコードが複雑になるだけで逆に遅くなるため、1仮説ごとにA/B計測して悪化した案を即座に捨て、負けた理由を1行残して同じ失敗案の再試行を防ぐ仕組みが欠かせません。


## 手順4 アプリ専用の割り切りと汎用ライブラリの前提を分ける

高速化を進めるほど、特定の用途だから成り立つ前提と汎用ライブラリで守るべき挙動の線引きが重要になります。
`deckard-ffmpeg` でその違いが表れているのが [96f7671f9b](https://github.com/timsoret/deckard-ffmpeg/commit/96f7671f9b) で追加された `libavformat/file.c` の `fast_ro` 経路です。

通常ファイルを読み取り専用で開くとき、 `fast_ro` は開いた時点の `fstat()` で得たサイズを保持し、以降の `AVSEEK_SIZE` と `SEEK_END` をシステムコールなしで返します。
4,096バイトのファイルを `avio_open` で開いたまま別ハンドルから4,096バイト追記して `avio_size` を呼び直すテストを動かすと、FFmpeg 9.1本体は4,096から8,192へ追従するのに対し、 `deckard-9.1-p4` は4,096のまま返りました。

書き終わったローカル動画ファイルを再生する専用プレイヤーでは不要な `fstat` を省けますが、録画中や追記中のファイルを扱う汎用ライブラリでは挙動が変わります。
他のソフトウェアで最適化するときも、アプリ固有の前提に依存する変更と汎用的に安全な変更は別コミットへ分けておくと、upstreamへのパッチ提出や将来の保守で切り戻しやすくなります。


# 自分のリポジトリへ持ち込む1仮説ごとの完了条件

ここまでをまとめると、自分のプロジェクトでAIエージェントと一緒に高速化を回すときは、実装指示より先に次の5点を1コミットの完了条件として渡すのが実用的です。

-   基準実装と最適化版の出力が対象コーパスすべてでバイト単位まで一致していること
-   空入力、端数、極端な値の境界テストが通り、Cや `unsafe` ではASanや番兵検査で境界外アクセスがないこと
-   公開または本番に近い実データを使い、単体計測とE2Eの両方を交互5回測って中央値で改善していること
-   LTOやPGOを触る場合はバイナリサイズとスタックフレーム上限も同時に確認していること
-   悪化または同等だった仮説はコードを残さず破棄し、理由を1行ログへ記録すること

以前 [Romacsを実測したとき](/blog/2026/3f1dca) や [zstd-rsを高速化したとき](/blog/2026/587a92) にも同じ構造が見えましたが、低レイヤの高速化で成果を安定して積み上げるには、複雑な最適化を思いつくことよりも、正しさを素早く判定して効果のない仮説を機械的に捨てられる検証環境を先に作ることが重要です。
まずは対象プロジェクトで一番時間がかかっている処理を1つ選び、基準出力との一致検査、端数と異常値の境界テスト、公開実データの交互ベンチの3点セットを用意すると、AIエージェントとの反復がそのまま再現可能な改善へつながります。

