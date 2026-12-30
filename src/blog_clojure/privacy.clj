(ns blog-clojure.privacy
  (:require
    [hiccup2.core :as hiccup]))


(def paths
  {:ja "/ja/privacy/index.html"
   :en "/en/privacy/index.html"})


(def urls
  {:ja "/ja/privacy/"
   :en "/en/privacy/"})


(def alternates
  [["en" (urls :en)]
   ["ja" (urls :ja)]
   ["x-default" (urls :en)]])


(def pages
  {:ja {:title "プライバシーポリシー"
        :description "Conao3 Notes と conao3.com 配下の関連サイトに適用されるプライバシーポリシー。"
        :lang "ja"}
   :en {:title "Privacy Policy"
        :description "Privacy policy for Conao3 Notes and related sites published under conao3.com."
        :lang "en"}})


(defn- advertising
  [en?]
  (if en?
    [:section
     [:h2 "Advertising"]
     [:p "This site and related sites under conao3.com (excluding ad-free sites such as fan-made derivative games) may use Google AdSense, a third-party advertising service."]
     [:p "Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this site and other websites."]
     [:p "Google's use of advertising cookies enables it and its partners to serve ads to users based on their visits to this site and other sites (personalized advertising)."]
     [:p "You can opt out of personalized advertising by visiting "
      [:a {:href "https://adssettings.google.com/"} "Google Ads Settings"]
      ". Alternatively, you can visit "
      [:a {:href "https://www.aboutads.info/choices/"} "www.aboutads.info"]
      " to opt out of third-party vendors' use of cookies for personalized advertising. For more information about how Google uses data for advertising, see "
      [:a {:href "https://policies.google.com/technologies/ads"} "Google's Policies and Terms (Advertising)"]
      "."]]
    [:section
     [:h2 "広告配信について"]
     [:p "本サイトおよび conao3.com 配下の関連サイト (二次創作ファンゲームなど広告非掲載のサイトを除く) では、第三者配信の広告サービス Google AdSense を利用することがあります。"]
     [:p "Google を含む第三者配信事業者は、Cookie を使用して、利用者が本サイトや他のウェブサイトに過去にアクセスした際の情報に基づいて広告を配信します。"]
     [:p "Google が広告 Cookie を使用することにより、Google やそのパートナーは、利用者の本サイトや他のサイトへのアクセス情報に基づく適切な広告 (パーソナライズ広告) を表示できます。"]
     [:p "パーソナライズ広告は "
      [:a {:href "https://adssettings.google.com/"} "Google の広告設定"]
      " で無効にできます。また、"
      [:a {:href "https://www.aboutads.info/choices/"} "www.aboutads.info"]
      " にアクセスすると、パーソナライズ広告に使われる第三者配信事業者の Cookie を無効にできます。Google による広告でのデータ利用の詳細は "
      [:a {:href "https://policies.google.com/technologies/ads?hl=ja"} "Google のポリシーと規約 (広告)"]
      " を参照してください。"]]))


(defn- analytics
  [en?]
  (if en?
    [:section
     [:h2 "Analytics and Local Data"]
     [:p "This site uses Cloudflare Web Analytics, a cookieless aggregate analytics service, to understand page views and referrers."]
     [:p "Scores, progress, and preferences in browser games ("
      [:a {:href "https://s.conao3.com/games/"} "https://s.conao3.com/games/"]
      ") and client-side tools are stored only in localStorage in your browser and are not sent to a server."]]
    [:section
     [:h2 "アクセス解析とブラウザ内保存データ"]
     [:p "アクセス解析には、Cookie を使用しない集計型ツールの Cloudflare Web Analytics を利用しています。ページビューや参照元を把握するために使います。"]
     [:p "ブラウザゲーム ("
      [:a {:href "https://s.conao3.com/games/"} "https://s.conao3.com/games/"]
      ") やクライアント側で動くツールのスコア、進行状況、設定は、利用者のブラウザ内の localStorage にのみ保存され、サーバーには送信されません。"]]))


(defn- disclaimer
  [en?]
  (if en?
    [:section
     [:h2 "Disclaimer"]
     [:p "Information on this site is provided with care, but I do not guarantee that it is complete or up to date. I am not liable for any damages arising from the use of the articles or tools."]]
    [:section
     [:h2 "免責事項"]
     [:p "本サイトでは正確な情報を掲載するよう努めていますが、その完全性や最新性を保証するものではありません。各記事やツールの利用によって生じた損害について、責任を負いかねます。"]]))


(defn- contact
  [en?]
  (if en?
    [:section
     [:h2 "Contact"]
     [:p "For questions about this policy or how this site handles data, contact me on "
      [:a {:href "https://x.com/conao_3"} "X (@conao_3)"]
      " or "
      [:a {:href "https://github.com/conao3"} "GitHub (conao3)"]
      "."]]
    [:section
     [:h2 "お問い合わせ"]
     [:p "本ポリシーや本サイトでのデータの取り扱いに関するお問い合わせは、"
      [:a {:href "https://x.com/conao_3"} "X (@conao_3)"]
      " または "
      [:a {:href "https://github.com/conao3"} "GitHub (conao3)"]
      " までお願いします。"]]))


(defn body
  [lang]
  (let [en? (= lang :en)
        {:keys [title]} (pages lang)]
    (hiccup/html
      [:article
       [:nav {:class "lang-switch" :aria-label "Language"}
        (for [[code label] [[:ja "Japanese"] [:en "English"]]]
          (if (= code lang)
            [:span {:aria-current "page"} label]
            [:a {:href (urls code) :hreflang (name code)} label]))]
       [:header [:h1 title]]
       [:div {:class "content"}
        (if en?
          [:p "This policy applies to Conao3 Notes ("
           [:a {:href "https://s.conao3.com"} "https://s.conao3.com"]
           ") and related sites and tools published under conao3.com, including "
           [:a {:href "https://s.conao3.com/games/"} "https://s.conao3.com/games/"]
           " and https://s.conao3.com/tools/*."]
          [:p "本ポリシーは、Conao3 Notes ("
           [:a {:href "https://s.conao3.com"} "https://s.conao3.com"]
           ") および conao3.com 配下で公開する関連サイトやツール ("
           [:a {:href "https://s.conao3.com/games/"} "https://s.conao3.com/games/"]
           " や https://s.conao3.com/tools/* など) に適用されます。"])
        (advertising en?)
        (analytics en?)
        (disclaimer en?)
        (contact en?)]])))
