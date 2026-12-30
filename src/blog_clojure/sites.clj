(ns blog-clojure.sites
  (:require
    [hiccup2.core :as hiccup]))


(def path "/sites/index.html")


(def url "/sites/")


(def sites
  [{:name "ぺこらを探せ (Find Pekora)"
    :host "pekopuzzle.conao3.com"
    :lang "ja"
    :text "Lean 4 で可解性と一意性を形式証明し、leanfran で TypeScript へ変換して動かす仮定法なしの 9×9 ロジックパズル。無料かつ広告なしでブラウザから遊べます。"
    :source "https://github.com/conao3/lean-pekopuzzle"}
   {:name "puchicade"
    :host "s.conao3.com/games"
    :url "https://s.conao3.com/games/"
    :lang "en"
    :text "開いたらすぐ始まる 1 回 1 分ほどのブラウザミニゲーム集。スライムを斬る連鎖アクション、60 秒の氷上釣り、山を崩す物理パズルを登録やインストールなしで遊べます。"
    :source "https://github.com/conao3/ts-puchicade"}
   {:name "jprs-secom-revoke"
    :host "jprs-secom-revoke.conao3.com"
    :lang "ja"
    :text "JPRS、セコムトラストシステムズ、NII UPKI の 12/19 証明書強制失効の対象かをホスト名、PEM、SHA-256 からまとめて判定するツール。OpenJDK SHA1PRNG のシリアル番号再現ラボと対象 CA 一覧も併設しています。"
    :source "https://github.com/conao3/ts-jprs-secom-revoke"}
   {:name "gh-lookout"
    :host "gh-lookout.conao3.com"
    :lang "en"
    :text "GitHub Actions の完了をターミナルで待つ gh 拡張。複数のエージェントが同じコミットの CI を待つときも、サーバーがまとめて結果を受け取り、各端末に知らせます。"
    :source "https://github.com/conao3/gh-lookout"}
   {:name "Elispore"
    :host "s.conao3.com/tools/elispore"
    :url "https://s.conao3.com/tools/elispore/"
    :lang "en"
    :text "GitHub にある Emacs のパッケージを探すサイト。定期的に更新するカタログを検索し、そのままソースへ移れます。"
    :source "https://github.com/conao3/ts-elispore"}
   {:name "JSON Schema Diff"
    :host "s.conao3.com/tools/json-schema-diff"
    :url "https://s.conao3.com/tools/json-schema-diff/"
    :lang "ja"
    :text "JSON Schema の変更前と変更後を比較し、後方互換性を壊す変更と、通らなくなる値の例を返すツール。Lean 4 で作った leanpact をブラウザ内で動かします。"
    :source "https://github.com/conao3/lean-leanpact"}
   {:name "Money Split"
    :host "s.conao3.com/tools/money-split"
    :url "https://s.conao3.com/tools/money-split/"
    :lang "en"
    :text "Lean 4 で合計保存と丸めを証明した金額計算ライブラリ leancent の按分計算シミュレータ。等分、比率、日割り、返金の計算をブラウザ内で行います。"
    :source "https://github.com/conao3/lean-leancent"}
   {:name "GNU Emacs マニュアル (機械翻訳)"
    :host "emacs-doc.conao3.com"
    :lang "ja"
    :text "GNU Emacs に同梱のマニュアルを PLaMo 翻訳で日本語に機械翻訳したもの。Emacs の開発版 (master) に合わせて毎日更新します。"
    :source "https://github.com/conao3/emacs-doc"}
   {:name "ritsulint"
    :host "s.conao3.com/tools/ritsulint"
    :url "https://s.conao3.com/tools/ritsulint/"
    :lang "ja"
    :text "日本の法令の linter。e-Gov 法令検索の法令 XML を読み、読替えの引用、位置で指す参照、番号、目次が条文と合わない箇所を一覧にします。"
    :source "https://github.com/conao3/rust-ritsulint"}
   {:name "deva"
    :host "deva.conao3.com"
    :lang "en"
    :text "トピックごとに 1 冊の本として書く、個人の知識ベース。英語の語彙、Org Mode、pstack などのガイドを置いています。"}
   {:name "Cloudflare Agents samples"
    :host "s.conao3.com/tools/cloudflare-agents"
    :url "https://s.conao3.com/tools/cloudflare-agents/"
    :lang "en"
    :text "Cloudflare Agents のプラットフォームで作ったサンプルを並べたダッシュボード。"
    :source "https://github.com/conao3/cloudflare-agents-sample"}])


(defn page
  []
  {:title "サイト"
   :description "conao3.com 配下で公開しているサイトとツールの一覧。"
   :body (hiccup/html
           [:article
            [:header [:h1 "サイト"]]
            [:div {:class "content"}
             [:p "このブログのほかに、conao3.com 配下で公開しているサイトとツールです。"]
             [:ul {:class "site-list"}
              (for [{:keys [name host url lang text source]} sites]
                [:li
                 [:a {:href (or url (str "https://" host "/")) :lang lang} [:strong name]]
                 [:span {:class "site-host"} host]
                 [:p text]
                 (when source
                   [:p {:class "site-source"} [:a {:href source} "ソースコード"]])])]]])})
