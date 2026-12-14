Title: Dockerもsudoも使わずにcargo test内で実Linuxのネットワーク障害を検証するwirebenchを作った
Date: 2026-12-10 13:58
Updated: 2026-12-10 13:58
Tags: rust cargo linux webassembly wasmtime testing networking docker snapshot performance tokio release rust-wirebench unkernel unkernel-rs


Rustで書いたネットワーククライアントの再接続やタイムアウトを本物のLinuxカーネル上でテストしようとすると、Dockerやroot権限の `tc` や `netns` を整える手間がかかります。
ソケット層をユーザー空間で差し替える方式ではテストコード側の書き換えが要り、Linuxカーネル特有のTCP再送やPath MTU Discoveryの挙動までは確かめられません。

この課題を解くため、Wasmtime上で本物のLinux 7.xカーネルを動かす [unkernel-rs](https://github.com/NJannasch/unkernel-rs) を利用したRustテスト基盤の [wirebench](https://github.com/conao3/rust-wirebench) を作りました。
通常の `cargo test` の中で複数のLinuxノードと仮想L2ケーブルを組み、無改造の `aarch64-unknown-linux-musl` バイナリを動かしながら回線断や遅延、パケットドロップやMTU制限とNAT障害を検証できます。

起動直後のメモリ状態はローカルとプロセス内にキャッシュします。
Linux x86\_64環境で2ノードのトポロジを立ち上げる時間はコールドブートの3.35秒から68 msまで縮まります。

wirebenchはApache-2.0ライセンスで公開しており、 [crates.ioのwirebench v0.1.2](https://crates.io/crates/wirebench) と [GitHub Releasesのv0.1.2](https://github.com/conao3/rust-wirebench/releases/tag/v0.1.2) から利用できます。
姉妹ツールの [cargo-unkernel](/blog/2026/820c48) が単一ノードのCargoランナーを担うのに対し、wirebenchは複数ノード間のL2ネットワークと障害注入を扱います。

<div class="github-card" data-repo="conao3/rust-wirebench"><a href="https://github.com/conao3/rust-wirebench"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>rust-wirebench</strong></span></span><span class="github-card-description">Test unmodified Rust network binaries across real Linux 7.x micro-VMs with programmable L2 fault injection inside cargo test</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #dea584"></span>Rust</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/d5f6da-wirebench-topology.svg)


# モックもDockerも使わずにネットワーク障害をテストするときの壁

Rustの分散システム向けシミュレータである [turmoil](https://github.com/tokio-rs/turmoil) は決定論的にネットワーク障害を再現できる一方、テスト対象に専用のソケット型へ置き換える変更を求めます。
外部クレートのHTTPクライアントや既存のTokioバイナリを無改造のまま検証したいときは、OSレベルのネットワークスタックが必要になります。

逆にDockerコンテナと `tc netem` や `iptables` を組み合わせると実カーネルの挙動を再現できますが、Dockerデーモンや特権コンテナが前提となりmacOSや権限制限のあるCIでは扱いにくくなります。
そこでWasmtime上で本物のLinux 7.3.4+を通常の1プロセスとして動かせる `unkernel-rs` に注目しました。

しかしupstreamの `unkernel-rs v0.11.3` に備わる `VirtualSwitch` は単一のL2ブロードキャストドメインを前提としており、ケーブル単位の非対称障害やMTU制限、カスタムのパケット検査フックを差し込めませんでした。
またスナップショット復元時にノードごとのネットワークデバイスを差し替える手段もありませんでした。

wirebenchではupstreamの `unkernel-rs` に対して `NetDeviceFactory` と `RamSnapshot::restore_with_config` の約55行のフックだけを加えた内部クレート `wirebench-unkernel` を用意し、その上にグラフ型のL2仮想ファブリックを実装しています。
差分はリポジトリ内の [unkernel-rs-net-device-hook.patch](https://github.com/conao3/rust-wirebench/blob/main/patches/unkernel-rs-net-device-hook.patch) として切り出しています。


# 最小限の導入と無改造Tokioバイナリのテスト

開発依存に `wirebench` を追加し、 `aarch64-unknown-linux-musl` ターゲットを入れます。
環境診断やスナップショット生成に使えるCLIの `cargo-wirebench` も用意しています。

```bash
cargo add --dev wirebench
rustup target add aarch64-unknown-linux-musl

# 必要に応じてCLIを導入する
cargo binstall cargo-wirebench
```

テストコードでは `Lab::builder()` でノードとケーブルを宣言し、無改造のサーバーとクライアントを `GuestBinary::cargo_build` でビルドして各ノードに起動します。

バイナリは9P2000.Lの読み取り専用マウントで配置するためコピーの待ち時間がありません。
標準出力は `vsock` 経由でストリーミングしながら待ち合わせできます。

```rust
use std::time::Duration;
use wirebench::{GuestBinary, Lab};

#[test]
fn client_recovers_after_cable_cut() -> wirebench::Result<()> {
    let server_bin = GuestBinary::cargo_build("examples/reconnecting-app", "echo-server")?;
    let client_bin = GuestBinary::cargo_build("examples/reconnecting-app", "reconnecting-client")?;

    let lab = Lab::builder()
        .seed(42)
        .node("server", |n| n.ip("10.0.0.2/24"))
        .node("client", |n| n.ip("10.0.0.1/24"))
        .cable("link", "client", "server")
        .build()?;

    let cable = lab.cable("link");
    let server = lab.node("server").spawn_binary(&server_bin, ["0.0.0.0:8080"])?;
    server.wait_for_stdout("LISTENING", Duration::from_secs(10))?;

    let client = lab.node("client").spawn_binary(&client_bin, ["10.0.0.2:8080"])?;
    client.wait_for_stdout("PONG seq=3 ", Duration::from_secs(10))?;

    cable.cut();
    client.wait_for_stdout("DISCONNECTED", Duration::from_secs(10))?;

    cable.reconnect();
    client.wait_for_stdout("RECONNECTED count=2", Duration::from_secs(10))?;

    cable.set_delay(Duration::from_millis(80));
    Ok(())
}
```

リポジトリ内の `examples/reconnecting-app` には `wirebench` へ一切依存しない通常のTokio TCPサーバーと再接続クライアントが入っています。
Linux x86\_64環境で `cargo test --release --workspace -- --nocapture --test-threads=1` を実行すると、正常通信と回線断からの再接続、遅延注入と確率的パケットドロップに加えWireshark互換のPCAPng記録まで1つのテストで通ります。

```text
[bench:2-node] total_ms: 376 (vm_boot_or_restore_ms: 36, guest_net_config_ms: 32)
[e2e:normal] baseline pongs=[(1, 1), (2, 0), (3, 3)], min_rtt=0ms
[e2e:cut+reconnect] recovered! total pongs=4
[e2e:delay] one-way=80ms -> measured TCP RTTs=[161, 164, 163]ms (max=164ms)
[e2e:drop] 30% drop -> new_drops=25, new_forwarded=56, ping_summary=round-trip min/avg/max = 0.231/0.461/0.888 ms
[e2e:done] pcap=12556 bytes, total test elapsed=8104ms
```

通常時のTCP往復時間は0から3 msに収まり、ICMPのping平均は0.461 msです。
`cable.set_delay(Duration::from_millis(80))` を入れるとTCP往復時間が161から164 msへ伸び、30%のドロップ率では81フレーム中25フレームが欠損しました。


# L2仮想ファブリックとルーターやNATの仕組み

wirebenchの仮想ケーブルは切断と再接続だけでなく、片道遅延やジッタやドロップ率、パケット複製や帯域制限や非対称障害、カスタムフィルタの `on_packet` を実行中に切り替えられます。
`on_packet` のコールバックにはIPv4とTCPやUDPのヘッダを解析した構造体を渡すので、TCP SYNだけを落として接続タイムアウトを検証するテストも数行で書けます。

MTU制限の `cable.set_mtu_with_pmtud(700)` を設定すると、700バイトを超えるIPv4フレームを落としたうえでRFC 1191準拠のICMP Type 3 Code 4を送信元へ返します。
E2EテストではこのICMPを受け取ったLinux 7.3.4+カーネルのPath MTU Discoveryが働き、1200バイトのTCPメッセージが自動分割されて届くことを確かめています。

複数のサブネットをまたぐ構成では `Lab::builder().router(...)` で実LinuxのL3ルーターノードを立てられます。
`unkernel` のゲストVMが持つ仮想NICは `eth0` 1本だけで802.1Q VLANも無効ですが、wirebenchではルーターの `eth0` に複数サブネットのIPと `net.ipv4.ip_forward=1` を設定し、ホスト側のL2ファブリックが宛先MACとARP対象IPに応じて送出ケーブルを隔離します。

この構成でClientとRouterとServerの3ノードをつなぐと、Router上のLinuxカーネルが実際にARPを解決してIPパケットを転送し、 `/proc/net/snmp` の `Ip.ForwDatagrams` が増えます。

`wan` 側のケーブルだけを切っても `lan` 側のClientとRouter間の疎通は保たれます。
そのため単一NICでも多段トポロジの障害分離を再現できます。

一方でupstreamの `unkernel.wasm` には `ip_tables` が入っておらず、Alpineイメージにも `nft` コマンドが含まれていません。
そのためステートフルSNATとConntrackはホスト側ファブリックの `NatTable` として純Rustで実装し、 `lab.attach_nat("wan", "10.20.0.1", Direction::AtoB)` で任意のケーブルへ差し込めるようにしました。

Server側へClientのプライベートIP向けの経路を一切入れない状態で接続すると、Serverは送信元としてWAN IPの `10.20.0.1` だけを受け取ります。
途中で `nat.flush_conntrack()` を呼ぶとNAT再起動やタイムアウトによるマッピング消失を再現でき、既存のTCP接続が切れたあとにクライアントが新しいNATポートで自動再接続する流れをオフラインで検証できます。


# スナップショットキャッシュによる起動高速化と既存手法との比較

テストケースごとに複数のLinuxカーネルを最初から起動すると、2ノード構成でも3秒以上かかります。
wirebenchでは起動直後に `eth0` だけ初期化して待機させたベースVMのメモリを `.ukram` ファイルとして保存し、各テストノードを並列復元することで待ち時間を削っています。

ベーススナップショットのサイズは約4.9 MiBです。
1度ディスクから読み込むと同じテストプロセス内の `OnceLock` に保持されます。

復元直後のゲストカーネルでは `ip link set dev eth0 address` でノード固有のMACアドレスをネイティブに書き換えられるため、単一スナップショットから何台でも独立したノードを複製できます。

Linux x86\_64環境で測った起動時間です。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<tbody>
<tr>
<td class="org-left">起動パターン</td>
<td class="org-left">VMの起動と復元</td>
<td class="org-left">ゲストのネットワーク設定</td>
<td class="org-left">合計起動時間</td>
</tr>

<tr>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
</tr>

<tr>
<td class="org-left">2ノードのコールドブート</td>
<td class="org-left">3299から3358 ms</td>
<td class="org-left">54から205 ms</td>
<td class="org-left">3353から3563 ms</td>
</tr>

<tr>
<td class="org-left">2ノードの初回DiskCache復元</td>
<td class="org-left">36 ms</td>
<td class="org-left">32 ms</td>
<td class="org-left">376 ms</td>
</tr>

<tr>
<td class="org-left">2ノードのMemoryCache復元</td>
<td class="org-left">33から94 ms</td>
<td class="org-left">34から81 ms</td>
<td class="org-left">68から175 ms</td>
</tr>

<tr>
<td class="org-left">3ノードのルーター構成のMemoryCache復元</td>
<td class="org-left">36から98 ms</td>
<td class="org-left">46から126 ms</td>
<td class="org-left">82から224 ms</td>
</tr>
</tbody>
</table>

ノードのメモリ割り当ては128 MiBで、2ノード構成では初回DiskCacheの読み込みに308 msがかかるため、VM復元36 msとゲストのネットワーク設定32 msを合わせて合計376 msになります。
同じプロセス内の2回目以降は2ノード構成が68から175 msで、3ノードのルーター構成でも82から224 msで立ち上がります。

既存手法との役割の違いは次の通りです。

<table border="2" cellspacing="0" cellpadding="6" rules="groups" frame="hsides">


<colgroup>
<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />

<col  class="org-left" />
</colgroup>
<tbody>
<tr>
<td class="org-left">手法</td>
<td class="org-left">必要なインフラ</td>
<td class="org-left">対象バイナリの改変</td>
<td class="org-left">実Linux TCP/IP</td>
<td class="org-left">主な使いどころ</td>
</tr>

<tr>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
<td class="org-left">---</td>
</tr>

<tr>
<td class="org-left"><code>wirebench</code></td>
<td class="org-left">なし</td>
<td class="org-left">不要</td>
<td class="org-left">あり</td>
<td class="org-left">無改造バイナリの回線断やMTUやNAT検証</td>
</tr>

<tr>
<td class="org-left"><code>turmoil</code></td>
<td class="org-left">なし</td>
<td class="org-left">ソケット差し替えが必要</td>
<td class="org-left">なし</td>
<td class="org-left">厳密な決定論による分散プロトコル検証</td>
</tr>

<tr>
<td class="org-left">Dockerと <code>tc netem</code></td>
<td class="org-left">Dockerと特権設定</td>
<td class="org-left">不要</td>
<td class="org-left">あり</td>
<td class="org-left">重い負荷試験やx86_64バイナリの検証</td>
</tr>

<tr>
<td class="org-left">仮想マシンやLinux CI</td>
<td class="org-left">VMまたはCI</td>
<td class="org-left">不要</td>
<td class="org-left">あり</td>
<td class="org-left">本番環境に近い最終結合テスト</td>
</tr>
</tbody>
</table>


# 現在の制約と今後の展開

この記事を書いた時点のv0.1.2では `aarch64` Linuxのみ対応しています。
ゲストのアーキテクチャを `unkernel-rs` に合わせているためです。

Wasmtime上でエミュレーション実行するため、数Gbpsのスループット計測や重いCPU負荷試験にはネイティブのLinuxマシンやコンテナが向きます。

決定論性にも明確な境界があり、ケーブル側のパケットドロップ率やジッタや複製判定は `LabBuilder::seed` から派生したPRNGで決定的である一方、複数のLinux VMがホストの実時間で並行動作するためTCP再送タイマーの発火順序やカーネル乱数は実機と同じ非決定性を残します。

また現時点ではupstreamの `unkernel-rs` にネットワークデバイス差し替えフックがないため、パッチ済みの `wirebench-unkernel` をワークスペース内から公開しています。
この差分は55行ほどなのでupstreamへPRとして還元し、取り込まれた段階で公式の `unkernel-rs` へ直接依存する形へ切り替える予定です。

今後は `unkernel-rs` の `time_warp` とケーブルの遅延スケジューラを仮想クロックで連動させ、数分かかるTCP keepaliveやNATアイドルタイムアウトのテストを数ミリ秒へ短縮したいと考えています。

まずは手元のRustプロジェクトで `cargo add --dev wirebench` を試してみてください。
普段の `cargo test` からケーブルを切る体験を確かめられます。

