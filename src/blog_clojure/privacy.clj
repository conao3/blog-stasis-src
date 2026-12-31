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
        :description "conao3 が提供するすべてのサービスに適用されるプライバシーポリシー。"
        :lang "ja"}
   :en {:title "Privacy Policy"
        :description "Privacy policy for all services operated by conao3."
        :lang "en"}})


(defn- intro
  [en?]
  (if en?
    [:p "This Privacy Policy explains how conao3 (\"I\") handles user and personal information. It applies to all services operated by conao3, including websites, web apps, games, browser extensions, and command-line tools (together, the \"services\")."]
    [:p "本プライバシーポリシーは、conao3 (以下「運営者」) による情報の取り扱いを説明するものです。運営者が提供するすべてのウェブサイト、ウェブアプリ、ゲーム、ブラウザ拡張機能、コマンドラインツールその他のサービス (以下「本サービス」) に適用されます。"]))


(defn- collection
  [en?]
  (if en?
    [:section
     [:h2 "Information I collect"]
     [:p "Depending on how you interact with the services, I may collect account and contact details, content and data you submit, and records of your communications and transactions."]
     [:p "I may also collect technical and usage information automatically (including through cookies, browser storage, and similar technologies), such as device identifiers, referral sources, and activity across the services. I may receive information from partners and external services you connect or use with the services."]]
    [:section
     [:h2 "取得する情報"]
     [:p "本サービスの利用方法に応じて、アカウントや連絡先に関する情報、利用者が送信するコンテンツやデータ、お問い合わせや取引の記録を取得することがあります。"]
     [:p "また、Cookie やブラウザのストレージ等の類似技術を含め、端末識別子、参照元、本サービスにおける利用状況などの技術情報や利用情報を自動的に取得することがあります。提携先や、利用者が連携または併用する外部サービスから情報を受け取ることもあります。"]]))


(defn- purposes
  [en?]
  (if en?
    [:section
     [:h2 "How I use information"]
     [:p "I may use the information I collect for the following purposes and any purposes incidental or related to them."]
     [:ul
      [:li [:strong "Service operations."] " To provide, operate, maintain, and protect the services, offer public features, manage inquiries and transactions, and fulfill legal and contractual obligations."]
      [:li [:strong "Research and development."] " To research, develop, evaluate, and improve existing and future products, services, and technologies, including through data analysis, AI model training and evaluation, and the creation, use, and publication of aggregate statistics."]
      [:li [:strong "Advertising and marketing."] " To promote the services and those of partners, and to deliver, optimize, and measure advertising and referral programs, including by combining and analyzing information about usage, interests, and transactions to personalize recommendations and advertising."]]]
    [:section
     [:h2 "利用目的"]
     [:p "取得した情報は、次の目的およびこれらに付随または関連する目的で利用することがあります。"]
     [:ul
      [:li [:strong "サービスの運営:"] " 本サービスの提供、運営、維持および保護、公開機能の提供、お問い合わせや取引の管理、法令および契約上の義務の履行。"]
      [:li [:strong "研究開発:"] " 既存および将来の製品、サービスおよび技術の研究、開発、評価および改善 (データ分析、AI モデルの学習および評価、統計情報の作成、利用および公表を含む)。"]
      [:li [:strong "広告および案内:"] " 本サービスや提携先の製品およびサービスの案内、広告の配信、最適化および効果測定、紹介プログラムの運営 (利用状況、関心、取引等に関する情報の組み合わせと分析によるパーソナライズを含む)。"]]]))


(defn- advertising
  [en?]
  (if en?
    [:section
     [:h2 "Advertising"]
     [:p "Some services use third-party advertising services, including Google AdSense."]
     [:p "Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to the services and other websites. Google's use of advertising cookies enables it and its partners to serve personalized ads based on visits to the services and other sites."]
     [:p "You can opt out of personalized advertising through "
      [:a {:href "https://adssettings.google.com/"} "Google Ads Settings"]
      " or "
      [:a {:href "https://www.aboutads.info/choices/"} "www.aboutads.info"]
      ". For details on how Google uses data for advertising, see "
      [:a {:href "https://policies.google.com/technologies/ads"} "Google's Policies and Terms (Advertising)"]
      "."]]
    [:section
     [:h2 "広告配信について"]
     [:p "本サービスの一部では、Google AdSense を含む第三者配信の広告サービスを利用することがあります。"]
     [:p "Google を含む第三者配信事業者は、Cookie を使用して、本サービスや他のウェブサイトへの過去のアクセス情報に基づき広告を配信します。Google が広告 Cookie を使用することにより、Google やそのパートナーは、利用者のアクセス情報に基づくパーソナライズ広告を表示できます。"]
     [:p "パーソナライズ広告は "
      [:a {:href "https://adssettings.google.com/"} "Google の広告設定"]
      " または "
      [:a {:href "https://www.aboutads.info/choices/"} "www.aboutads.info"]
      " で無効にできます。Google による広告でのデータ利用の詳細は "
      [:a {:href "https://policies.google.com/technologies/ads?hl=ja"} "Google のポリシーと規約 (広告)"]
      " を参照してください。"]]))


(defn- sharing
  [en?]
  (if en?
    [:section
     [:h2 "Sharing information"]
     [:p "I may share information with service providers, business partners, and other third parties, including those located outside Japan, in connection with the purposes described in this policy, subject to applicable laws and contractual obligations. Content submitted to public features may be displayed publicly."]
     [:p "Where required by applicable law, I will obtain your consent before sharing or otherwise processing your information."]]
    [:section
     [:h2 "外部への提供"]
     [:p "本ポリシーに記載した目的のため、適用法令および契約上の義務に従い、業務委託先、提携先その他の第三者 (日本国外の事業者を含む) に情報を提供することがあります。公開機能に送信された内容は一般に公開されることがあります。"]
     [:p "適用法令で必要とされる場合は、情報の提供その他の取り扱いの前に利用者の同意を得ます。"]]))


(defn- protection
  [en?]
  (if en?
    [:section
     [:h2 "Data protection and retention"]
     [:p "I use technical and organizational safeguards to protect information. How long information is kept depends on its purpose, the service you use, and applicable legal and contractual requirements."]]
    [:section
     [:h2 "データの保護と保持"]
     [:p "情報を保護するため、技術的および組織的な安全管理措置を講じます。情報の保持期間は、利用目的、利用するサービス、法令および契約上の要件に応じて異なります。"]]))


(defn- rights
  [en?]
  (if en?
    [:section
     [:h2 "Your rights and choices"]
     [:p "You can contact me to request access to, correction of, or deletion of your information, or to ask me to stop using or sharing it. You can also withdraw consent where I rely on it. I handle requests in accordance with applicable law."]]
    [:section
     [:h2 "利用者の権利と選択"]
     [:p "利用者は、自身の情報の開示、訂正、削除、利用や提供の停止を求めることができます。同意に基づく取り扱いについては、同意を撤回することもできます。適用法令に従って対応します。"]]))


(defn- disclaimer
  [en?]
  (if en?
    [:section
     [:h2 "Disclaimer"]
     [:p "Information in the services is provided with care, but I do not guarantee that it is complete or up to date. I am not liable for any damages arising from the use of the services."]]
    [:section
     [:h2 "免責事項"]
     [:p "本サービスでは正確な情報を掲載するよう努めていますが、その完全性や最新性を保証するものではありません。本サービスの利用によって生じた損害について、責任を負いかねます。"]]))


(defn- contact
  [en?]
  (if en?
    [:section
     [:h2 "Contact"]
     [:p "For questions about this policy or your data, contact me on "
      [:a {:href "https://x.com/conao_3"} "X (@conao_3)"]
      " or "
      [:a {:href "https://github.com/conao3"} "GitHub (conao3)"]
      "."]]
    [:section
     [:h2 "お問い合わせ"]
     [:p "本ポリシーやデータの取り扱いに関するお問い合わせは、"
      [:a {:href "https://x.com/conao_3"} "X (@conao_3)"]
      " または "
      [:a {:href "https://github.com/conao3"} "GitHub (conao3)"]
      " までお願いします。"]]))


(defn- changes
  [en?]
  (if en?
    [:section
     [:h2 "Changes"]
     [:p "I may update this policy as practices or applicable law change. The latest version is always published on this page."]]
    [:section
     [:h2 "本ポリシーの変更"]
     [:p "取り扱いや適用法令の変更などに応じて、本ポリシーを改定することがあります。最新の内容は本ページに掲載します。"]]))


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
        (intro en?)
        (collection en?)
        (purposes en?)
        (advertising en?)
        (sharing en?)
        (protection en?)
        (rights en?)
        (disclaimer en?)
        (contact en?)
        (changes en?)]])))
