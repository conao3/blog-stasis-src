Title: FFmpeg 9.1フォークのDeckard FFmpegをLinuxで同一条件ビルドして実測比較する
Date: 2026-12-15 16:58
Updated: 2026-12-15 16:58
Draft: true
Tags: ffmpeg deckard-ffmpeg c assembly avx2 simd performance benchmark differential-testing testing linux video


2026年12月14日、Tim Soretさんが自作の動画プレイヤーDeckard Player向けに最適化したFFmpeg 9.1のLGPL-2.1+フォーク [deckard-ffmpeg](https://github.com/timsoret/deckard-ffmpeg) を公開しました。
[公式の解説ページ](https://deckardplayer.com/ffmpeg/) には4K動画の初回起動が最大33.5倍、4K 10-bitのLanczosスケーリングが5.45倍、8K ProRes 4444が+57.4%という実測値が並び、公開直後のX投稿は35万回以上閲覧されています。

<div class="tweet-card"><a href="https://x.com/timsoret/status/2132552968234779038"><span class="tweet-card-header"><img class="tweet-card-avatar" src="/img/tweet-avatar-timsoret.jpg" alt=""><span class="tweet-card-author"><strong>Tim Soret</strong><span>@timsoret</span></span><svg class="tweet-card-logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></span><span class="tweet-card-text">To build @DeckardPlayer, the fastest video player in the world, I had to go to the metal and try the impossible: improving FFmpeg.</span><span class="tweet-card-text">FFmpeg is one of the most battle-hardened, heavily optimized codebases in software history, used for every video platform, supporting hundreds of millions of people every day.</span><span class="tweet-card-text">Yet it turns out, it could still be pushed dramatically further across demuxers, hardware pools, AV1 seeking, 8K ProRes, and 10/12-bit libswscale, beating even official BtbN GCC 16.2 builds 9 for 9 on libswscale while staying bit-exact.</span><span class="tweet-card-text">In a few days, we made FFmpeg 9.1:</span><span class="tweet-card-text">– Up to 28× faster to open 4K video</span><span class="tweet-card-text">– Up to 2.8× faster to seek 4K &amp; 8K AV1</span><span class="tweet-card-text">– +50% to 2.5× faster on 8K 12-bit ProRes 4444 (the heavier the film grain, the bigger the win)</span><span class="tweet-card-text">– Up to 5× faster on 4K 10-bit scaling</span><span class="tweet-card-text">– Plus 3 real bugs caught &amp; fixed in official FFmpeg 9.1 (including silent chroma corruption &amp; a memory overrun)</span><span class="tweet-card-text">Bit-exact. Zero regressions. Open source today, with a 1-command benchmark on real public footage so you can verify it on your own CPU. This is what's possible now.</span><span class="tweet-card-text">This is Deckard FFmpeg, our optimized version, and definitive proof that human code is not the gold standard anymore.</span><span class="tweet-card-text">https://deckardplayer.com/ffmpeg/</span><time class="tweet-card-time" datetime="2026-12-14T14:07:03-0500">2026-12-14 14:07</time></a></div>

公式ベンチマークはWindows上でLTOと実映像学習PGOを有効にしたMSVCビルドと汎用のBtbN GCCビルドの比較が中心です。
コンパイラやビルド条件を除いた実装差を確かめるため、Linux x86\_64の独立環境でFFmpeg 9.1本体と並べて実測しました。

同一GCCと非PGOで比較すると、 `libswscale` の4K 10-bit変換は2.3倍から2.7倍、ファイルを開く処理は最大9.5倍速くなる一方、4K HEVCのソフトウェアデコードは同等にとどまりました。
あわせて最適化時の差分テストと番兵検査で再現できるupstream側のNV12不具合も確認できました。

<div class="github-card" data-repo="timsoret/deckard-ffmpeg"><a href="https://github.com/timsoret/deckard-ffmpeg"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>timsoret/<strong>deckard-ffmpeg</strong></span></span><span class="github-card-description">Performance-optimized, strictly LGPL-2.1+ fork of FFmpeg built for instant cold open, fast 4K AV1 scrubbing, and 8K ProRes playback.</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #555555"></span>C</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/9bfffd-overview.svg)


# 同一GCCと非PGOでの実測比較

比較対象にはFFmpeg 9.1のupstreamベース [0cad0744d7](https://github.com/timsoret/deckard-ffmpeg/commit/0cad0744d7) と [deckard-9.1-p4](https://github.com/timsoret/deckard-ffmpeg/releases/tag/deckard-9.1-p4) の [e9e2b0291d](https://github.com/timsoret/deckard-ffmpeg/commit/e9e2b0291d) を選び、Intel Xeon 2.10 GHz 4コアとメモリ15 GiBの独立したLinux x86\_64クラウド環境で計測しました。
両ビルドとも [ci.yml](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/.github/workflows/ci.yml) の `linux-x86_64` と同じ `--disable-everything` 構成を使い、GCC 13.3.0とNASM 2.16.01でPGOなしのままビルドしたところ、所要時間はFFmpeg 9.1本体が113秒、 `deckard-9.1-p4` が112秒でした。

入力には [run\_public\_bench.sh](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/bench/run_public_bench.sh) と同じ公開実映像からJellyfinの1080p AVC MP4と4K HEVC HDR10 MP4、FFmpeg FATEのDNxHR 12-bit MOV、および4K HEVCから切り出した実フレームと4K ProRes 422 HQを使いました。
各入力で1回のウォームアップ後に両ビルドを交互に5回測って中央値を取りました。

![img](../../../../resources/public/img/9bfffd-bench-compare.svg)

結果を並べると、ファイルを開く処理と `libswscale` の4K 10-bit変換、DNxHRとProResのデコードでは非PGOのLinux GCCでも処理時間の短縮が確認できました。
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

同じ環境でFFmpeg付属のアセンブリ検証ツール `checkasm` を動かすと、FFmpeg 9.1本体で8,583件、 `deckard-9.1-p4` で追加したAVX2カーネル分を含む8,673件がすべて通過しました。
カーネル単体のサイクル計測でも、新設および書き換え対象のAVX2実装はすべて本体の最速経路を上回っています。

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


# 速くなる仕組みと4K HEVCで差が出ない理由

H.264 MP4のCold Openが12.1 msから1.5 ms、DNxHR MOVが10.7 msから1.1 msまで縮んだ主因は、 [f22117c895](https://github.com/timsoret/deckard-ffmpeg/commit/f22117c895) と [bbd3c87b16](https://github.com/timsoret/deckard-ffmpeg/commit/bbd3c87b16) で各デコーダへ `FF_CODEC_CAP_SKIP_FRAME_FILL_PARAM` を導入した点にあります。
通常の `avformat_find_stream_info` は画素フォーマットや解像度を確定させるために先頭フレームを実際にデコードするのですが、 `deckard-ffmpeg` ではSPSとPPSのヘッダ解析だけでストリーム情報を埋めて本体のデコードを省いています。

実測の内訳を見ても、 `avformat_open_input` 単体はほぼ変わらないまま `avformat_find_stream_info` がH.264で11.5 msから0.9 ms、DNxHRで10.2 msから0.7 msへ減りました。
取得できた幅、高さ、画素フォーマット、フレームレートも両ビルドで一致しています。

4K HEVC MP4はコンテナヘッダ時点で必要な情報がそろっており `find_stream_info` の負荷がもともと小さいため、0.9 ms対0.8 msと差はほとんど出ませんでした。

`libswscale` が2.3倍から2.7倍速くなったのは、 `sws_scale` のマルチスレッド処理に [2e5de03bcb](https://github.com/timsoret/deckard-ffmpeg/commit/2e5de03bcb) や [9b8b05a89b](https://github.com/timsoret/deckard-ffmpeg/commit/9b8b05a89b) で追加された10-bitと12-bit向けのAVX2水平スケーリングと半クロマRGB32の融合カーネルが組み合わさったためです。
DNxHRの1.6倍とProResの1.1倍から1.2倍についても、 [037a1aa19c](https://github.com/timsoret/deckard-ffmpeg/commit/037a1aa19c) の2ブロック同時IDCTと [95c4162d67](https://github.com/timsoret/deckard-ffmpeg/commit/95c4162d67) のインプレースゼロ化IDCTが処理時間を短縮しています。

4K HEVC HDR10のソフトウェアデコードでは、 [921b7a65ca](https://github.com/timsoret/deckard-ffmpeg/commit/921b7a65ca) で導入した256-bit AVX2の `hevc_idct` が単体で1.8倍から2.0倍速くなっています。
しかし120フレームの全体時間では1スレッドが4,896.6 ms対4,904.7 ms、並列が1,767.1 ms対1,825.0 msとなり、差が出ませんでした。

Windowsの公式計測でHEVCが伸びている背景には、PGOの寄与に加えて [4b83a9b0a7](https://github.com/timsoret/deckard-ffmpeg/commit/4b83a9b0a7) の逆数テーブルによるCABAC復号の高速化があります。
MSVCではGNUインラインアセンブリが無効になり、CABAC復号がCフォールバックしていたためです。

Linux GCCビルドはもともとインラインアセンブリ版のCABACが有効なため、IDCTの短縮分だけではデコード全体の中央値に差が表れにくい結果になりました。


# 差分テストと番兵検査で再現できたFFmpeg 9.1の不具合

`deckard-ffmpeg` が公開している [NV12向けの独立パッチ](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/patches/upstream/0001-swscale-x86-fix-yuv2nv12cX-avx2-dither-and-overrun.patch) は、FFmpeg 9.1本体の `ff_yuv2nv12cX_avx2` にあるクロマ値のずれと行末の境界外書き込みを指摘しています。
実際に両ビルドの `libswscale` へリンクする小さなCプログラムを書き、出力行の末尾64バイトへ `0xA5` の番兵バイトを敷いたうえで、純Cの `-cpuflags 0` とAVX2有効時の出力を比べました。

```text
upstream FFmpeg 9.1 (0cad0744d7):
  68x32->34x16 const514 BILINEAR      Ydiff=0 UVdiff=112    OOB_Y=84 OOB_UV=98
  68x32->34x16 ramp     BILINEAR      Ydiff=0 UVdiff=56     OOB_Y=84 OOB_UV=98
  3840x2160->1920x1080 const514 BITEX Ydiff=0 UVdiff=517440 OOB_Y=0  OOB_UV=0
  3840x2160->1920x1080 ramp     BITEX Ydiff=0 UVdiff=258481 OOB_Y=0  OOB_UV=0

deckard-9.1-p4 (e9e2b0291d):
  68x32->34x16 const514 BILINEAR      Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
  68x32->34x16 ramp     BILINEAR      Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
  3840x2160->1920x1080 const514 BITEX Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
  3840x2160->1920x1080 ramp     BITEX Ydiff=0 UVdiff=0      OOB_Y=0  OOB_UV=0
```

FFmpeg 9.1本体では、クロマ幅が8の倍数にならない `68x32` から `34x16` への変換でUV面に最大112バイトの差分が生じ、行末の番兵領域にもY面で84バイト、UV面で98バイトの合計182バイトが書き込まれました。
4Kから1080pへの縮小でも、厳密一致を求める `SWS_BITEXACT` を指定した状態でUV面に最大517,440バイトの差分が残ります。

差分を確認すると、FFmpeg 9.1本体のアセンブリは `punpcklwd` でUとVを交互に並べたあとに非インターリーブ順のディザベクトルを加えており、C実装とディザの対応がずれていました。
さらにループ末尾で幅の端数を考慮せず16バイト単位で書き込んでいたため、クロマ幅が8の倍数でない行で末尾をはみ出します。

公開実映像の4K 1フレームを `ffmpeg` コマンドで変換してSHA-256を比較したところ、FFmpeg 9.1本体はNV12 bilinearとBGRA bicubic半クロマの2種でAVX2出力が純Cと食い違いました。
対する `deckard-9.1-p4` は番兵テスト8件すべてで差分0バイトかつ境界外書き込み0バイトになり、実映像5種もすべて純CとSHA-256が完全に一致しました。


# 再生専用フォークとしての前提の違い

`deckard-ffmpeg` はローカル動画プレイヤーの応答速度を最優先に設計されており、汎用ライブラリとしてのFFmpegとは前提の置き方が異なります。
その違いがコード上に表れている例が、 [96f7671f9b](https://github.com/timsoret/deckard-ffmpeg/commit/96f7671f9b) で追加された `libavformat/file.c` の `fast_ro` 経路です。

通常ファイルを読み取り専用で開くとき、 `fast_ro` はその時点の `fstat()` で得たファイルサイズを保持し、以降の `AVSEEK_SIZE` と `SEEK_END` をシステムコールなしで返します。
4,096バイトのファイルを `avio_open` で開いたまま別ハンドルから4,096バイト追記して `avio_size` を呼び直すテストを動かすと、FFmpeg 9.1本体は4,096から8,192へ追従するのに対し、 `deckard-9.1-p4` は4,096のまま返りました。

すでに書き終わったローカル動画ファイルを再生する用途では不要な `fstat` を省けますが、録画中や追記中のファイルを扱う用途では前提が異なります。
またTim SoretさんはXの返信で、FFmpegコミュニティがAI生成コードに否定的なためupstreamへパッチを提出する予定はないと述べており、当面はDeckard Player向けの独立フォークとして維持される見込みです。


# 検証を先に置く最適化の設計から持ち帰れること

`deckard-ffmpeg` が3日間で45コミットを破綻なく積み上げ、既存のNV12不具合まで検出できた背景には、実装と同時に用意された3層の検証体制があります。

-   合成データを使わず公開済みの実映像をSHA-256検証付きで自動取得する [run\_public\_bench.sh](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/bench/run_public_bench.sh) を置き、第三者が自分のCPUで1コマンドで再測できる形にしています。
-   `checkasm` 8,673件の通過に加え、純Cの `-cpuflags 0` とSIMD出力のSHA-256を全ケースで突き合わせ、速度を上げても画素が1ビットも変わらないことを機械的に確かめています。
-   [bench\_swscale.cpp](https://github.com/timsoret/deckard-ffmpeg/blob/e9e2b0291d/bench/bench_swscale.cpp) で各行の右側に `0xA5` の番兵バイトを敷き、端数幅や極端な画素値を通すことでメモリ破壊を自動で検出しています。

この構成はFFmpegに限らず、CやRustの高速化をAIエージェントと進める場面でもそのまま応用できます。

以前 [Romacsを実測したとき](/blog/2026/3f1dca) や [zstd-rsを高速化したとき](/blog/2026/587a92) にも感じたことですが、基準実装との出力一致、境界を検査する番兵テスト、誰でも再実行できる公開実データの3点を速度計測とあわせて先に用意しておくと、書き換えを進めても回帰や既存バグを早い段階で検出できます。

