(ns blog-clojure.core-test
  (:require
    [blog-clojure.core :as core]
    [clojure.string :as str]
    [clojure.test :refer [deftest is testing]]))


(deftest split-fenced-code-round-trips
  (doseq [body ["" "text" "text\n" "a\n\n```clj\n(+ 1 2)\n```\n\nb"
                "```\nunclosed\n\n\n" "~~~\n```\n~~~\n" "````md\n```\nx\n```\n````\nend\n"]]
    (is (= body (apply str (map second (core/split-fenced-code body))))))
  (testing "a longer fence contains shorter ones"
    (is (= [[true "````md\n```\nx\n```\n````"] [false "\nend\n"]]
           (core/split-fenced-code "````md\n```\nx\n```\n````\nend\n"))))
  (testing "three backticks used as inline code do not open a fence"
    (is (= [[false "```x``` text\nmore\n"]]
           (core/split-fenced-code "```x``` text\nmore\n")))))


(deftest plain-markdown-keeps-fenced-code
  (let [code "```python\ndef f(): pass\n\n\n\ndef g(): pass  # [x](/y)\n<span class=\"math\" data-tex=\"eA==\"></span>\n```"]
    (is (= (str "before\n\n" code "\n\nafter")
           (core/plain-markdown (str "\n\nbefore\n\n\n\n" code "\n\n\n\nafter\n"))))))


(deftest plain-markdown-rewrites-prose
  (is (= "[post](https://s.conao3.com/blog/2026/abcdef)" (core/plain-markdown "[post](/blog/2026/abcdef)")))
  (is (= "![a](https://s.conao3.com/img/a.png)"
         (core/plain-markdown "![a](../../../../resources/public/img/a.png)")))
  (is (= "$x$" (core/plain-markdown "<span class=\"math\" data-tex=\"eA==\"></span>"))))


(deftest entry-metadata-validation
  (let [valid (fn [path metadata] (core/validate-entry-metadata path metadata))
        post "/blog/2026/abcdef.html"
        article "/article/sample.html"]
    (is (= post (valid post {:title "T" :date "2026-01-02 03:04"})))
    (is (= post (valid post {:title "T" :date "2026-01-02" :updated "2026-01-03 04:05:06"})))
    (is (= article (valid article {:title "T" :updated "2026-01-02 03:04"})))
    (is (= post (valid post {:draft "true"})))
    (doseq [[path metadata message]
            [[post {:date "2026-01-02"} #"Missing Title: /blog/2026/abcdef\.html"]
             [post {:title "T"} #"Missing Date: /blog/2026/abcdef\.html"]
             [post {:title "T" :updated "2026-01-02"} #"Missing Date: "]
             [article {:title "T"} #"Missing Date or Updated: "]
             [post {:title "T" :date "2026-1-2"} #"Invalid Date .*: /blog/2026/abcdef\.html"]
             [post {:title "T" :date "2026-13-02"} #"Invalid Date "]
             [post {:draft "true" :date ""} #"Invalid Date "]
             [post {:title "T" :date "2026-01-02" :updated "soon"} #"Invalid Updated "]]]
      (is (thrown-with-msg? clojure.lang.ExceptionInfo message (valid path metadata))))))


(deftest node-worker-failure-is-reported
  (let [script (java.io.File/createTempFile "worker" ".mjs")]
    (try
      (spit script "process.exit(3)\n")
      (let [error (try (core/node-request (core/node-worker (str script)) {:x 1})
                       (catch clojure.lang.ExceptionInfo e e))]
        (is (= {:script (str script) :exit 3} (ex-data error)))
        (is (str/includes? (ex-message error) (str script))))
      (finally
        (.delete script)))))


(deftest rfc3339-uses-the-local-zone-of-the-date
  (is (= "2026-03-31T09:00:00+09:00" (core/rfc3339 "2026-03-31 09:00")))
  (is (= "2026-07-01T00:00:00-04:00" (core/rfc3339 "2026-07-01"))))


(deftest internal-link-checks
  (let [page (fn [path body & {:as extra}] [path (merge {:post? true :markdown? true :path path :body body} extra)])
        a "/blog/2026/aaaaaa.html"
        b "/blog/2026/bbbbbb.html"
        link "<a href=\"/blog/2026/bbbbbb#x\">b</a>"]
    (is (= #{a b} (set (keys (core/check-internal-links false (into {} [(page a link) (page b "")]))))))
    (is (thrown-with-msg? clojure.lang.ExceptionInfo #"Broken internal link"
          (core/check-internal-links false (into {} [(page a link)]))))
    (is (thrown-with-msg? clojure.lang.ExceptionInfo #"links to draft"
          (core/check-internal-links false (into {} [(page a link) (page b "" :draft? true)]))))))


(deftest robots-txt-declares-tool-sitemaps
  (let [txt core/robots-txt]
    (doseq [url ["https://s.conao3.com/sitemap.xml"
                 "https://s.conao3.com/games/sitemap.xml"
                 "https://s.conao3.com/tools/elispore/sitemap.xml"
                 "https://s.conao3.com/tools/json-schema-diff/sitemap.xml"
                 "https://s.conao3.com/tools/money-split/sitemap.xml"
                 "https://s.conao3.com/tools/ritsulint/sitemap.xml"
                 "https://s.conao3.com/tools/cloudflare-agents/sitemap.xml"]]
      (is (str/includes? txt (str "Sitemap: " url "\n"))))))


(deftest extract-headings-preserves-inline-math
  (let [html "<h2 id=\"gln\">任意階数<span class=\"math\" data-tex=\"XG1hdGhybXtHTH1fbg==\"></span>の<code>相互律</code></h2>"
        headings (core/extract-headings html)]
    (is (= [{:level 2
             :id "gln"
             :html-label "任意階数<span class=\"math\" data-tex=\"XG1hdGhybXtHTH1fbg==\"></span>の相互律"}]
           headings))))


(deftest llms-txt-lists-tools
  (let [txt (core/llms-txt [] [])
        tools-index (str/index-of txt "## Tools")
        pages-index (str/index-of txt "## Pages")
        blogs-index (str/index-of txt "## Blogs")]
    (is (some? tools-index))
    (is (< pages-index tools-index blogs-index))
    (is (str/includes? txt "## Tools\n\n"))
    (doseq [url ["https://s.conao3.com/games/"
                 "https://s.conao3.com/tools/elispore/"
                 "https://s.conao3.com/tools/json-schema-diff/"
                 "https://s.conao3.com/tools/money-split/"
                 "https://s.conao3.com/tools/ritsulint/"
                 "https://s.conao3.com/tools/cloudflare-agents/"]]
      (is (str/includes? txt (str "](" url ")"))))))


(deftest single-post-tags-noindex-and-excluded-from-sitemap
  (let [posts {"/blog/2026/aaaaaa.html" {:post? true :title "Post A" :date "2026-12-01" :lang "ja" :tags ["shared" "only-one"]}
               "/blog/2026/aaaaab.html" {:post? true :title "Post A EN" :date "2026-12-01" :lang "en" :original "/blog/2026/aaaaaa.html" :tags ["shared" "only-one"]}
               "/blog/2026/bbbbbb.html" {:post? true :title "Post B" :date "2026-12-02" :lang "ja" :tags ["shared"]}}
        pages (core/tag-pages posts)
        single-page (get pages "/tags/only-one.html")
        shared-page (get pages "/tags/shared.html")
        single-html (core/render-page "/tags/only-one.html" single-page)
        shared-html (core/render-page "/tags/shared.html" shared-page)
        xml (core/sitemap-xml pages)]
    (is (= "noindex, follow" (:robots single-page)))
    (is (nil? (:robots shared-page)))
    (is (str/includes? single-html "<meta content=\"noindex, follow\" name=\"robots\">"))
    (is (not (str/includes? shared-html "name=\"robots\"")))
    (is (str/includes? xml "<loc>https://s.conao3.com/tags/</loc>"))
    (is (str/includes? xml "<loc>https://s.conao3.com/tags/shared</loc>"))
    (is (not (str/includes? xml "/tags/only-one")))))


(def ^:private default-site
  (delay (core/site {:drafts? false})))


(defn- rendered-page
  [pages path]
  (when-let [page (get pages path)]
    (if (fn? page) (page nil) (str page))))


(deftest privacy-policy-pages
  (let [pages @default-site
        ja (rendered-page pages "/ja/privacy/index.html")
        en (rendered-page pages "/en/privacy/index.html")]
    (is (some? ja))
    (is (some? en))
    (doseq [html [ja en]]
      (is (str/includes? html "Google AdSense"))
      (is (re-find #"(?i)cookie" html))
      (is (str/includes? html "https://adssettings.google.com/"))
      (is (str/includes? html "https://www.aboutads.info/choices/"))
      (is (str/includes? html "https://policies.google.com/technologies/ads"))
      (doseq [name [(str "Yama" "shita") (str (char 0x5C71) (char 0x4E0B))]]
        (is (not (str/includes? html name))))
      (doseq [code [0x00B7 0x30FB 0x2014]]
        (is (not (str/includes? html (str (char code)))))))
    (testing "broad policy sections without service-specific details"
      (doseq [[html headings]
              [[ja ["取得する情報" "利用目的" "広告配信について" "外部への提供"
                    "データの保護と保持" "利用者の権利と選択" "免責事項" "お問い合わせ"
                    "本ポリシーの変更"]]
               [en ["Information I collect" "How I use information" "Advertising"
                    "Sharing information" "Data protection and retention"
                    "Your rights and choices" "Disclaimer" "Contact" "Changes"]]]]
        (is (= headings (map second (re-seq #"<section><h2[^>]*>([^<]+)</h2>" html)))))
      (doseq [text ["サービスの運営" "研究開発" "広告および案内"
                    "https://policies.google.com/technologies/ads?hl=ja"]]
        (is (str/includes? ja text)))
      (doseq [text ["Service operations" "Research and development" "Advertising and marketing"]]
        (is (str/includes? en text)))
      (doseq [html [ja en]
              text ["https://x.com/conao_3" "https://github.com/conao3"]]
        (is (str/includes? html text)))
      (doseq [html [ja en]
              specific ["H5 Games Ads" "Cloudflare Web Analytics" "localStorage"
                        "https://s.conao3.com/games/" "https://s.conao3.com/tools/*"]]
        (is (not (str/includes? html specific)))))
    (testing "no claim that game data stays in the browser"
      (is (not (str/includes? ja "サーバーには送信されません")))
      (is (not (str/includes? en "not sent to a server"))))
    (testing "mutual hreflang alternates"
      (doseq [html [ja en]]
        (is (re-find #"<link[^>]*hreflang=\"en\"[^>]*href=\"https://s\.conao3\.com/en/privacy/\"|<link[^>]*href=\"https://s\.conao3\.com/en/privacy/\"[^>]*hreflang=\"en\"" html))
        (is (re-find #"<link[^>]*hreflang=\"ja\"[^>]*href=\"https://s\.conao3\.com/ja/privacy/\"|<link[^>]*href=\"https://s\.conao3\.com/ja/privacy/\"[^>]*hreflang=\"ja\"" html))
        (is (re-find #"<link[^>]*hreflang=\"x-default\"[^>]*href=\"https://s\.conao3\.com/en/privacy/\"|<link[^>]*href=\"https://s\.conao3\.com/en/privacy/\"[^>]*hreflang=\"x-default\"" html))))
    (testing "footer links"
      (is (str/includes? ja "<a href=\"/ja/privacy/\">プライバシーポリシー</a></footer>"))
      (is (str/includes? en "<a href=\"/en/privacy/\">Privacy Policy</a></footer>")))))


(deftest adsense-default-configuration-and-ads-txt
  (let [pages @default-site
        ja-html (rendered-page pages "/article/clojure-ecosystem.html")
        not-found (rendered-page pages "/404.html")
        preview-path (first (filter #(str/starts-with? % "/preview/") (keys pages)))
        preview (rendered-page pages preview-path)]
    (is (= "ca-pub-6967466971667895" core/*adsense-client*))
    (is (= "7222965884" core/*adsense-post-slot*))
    (is (= "google.com, pub-6967466971667895, DIRECT, f08c47fec0942fa0\n"
           (rendered-page pages "/ads.txt")))
    (is (str/includes? ja-html "adsbygoogle.js?client=ca-pub-6967466971667895"))
    (is (str/includes? ja-html "data-ad-slot=\"7222965884\""))
    (doseq [html [not-found preview]]
      (is (not (str/includes? html "adsbygoogle.js")))
      (is (not (str/includes? html "google-adsense-account")))
      (is (not (str/includes? html "class=\"ad-slot\""))))))


(deftest adsense-tags-are-omitted-when-unconfigured
  (binding [core/*adsense-client* nil
            core/*adsense-post-slot* nil]
    (let [pages (core/site {:drafts? false})]
      (is (nil? (get pages "/ads.txt")))
      (doseq [path (filter #(str/ends-with? % ".html") (keys pages))]
        (let [html (rendered-page pages path)]
          (is (not (str/includes? html "adsbygoogle.js")) (str path))
          (is (not (str/includes? html "google-adsense-account")) (str path)))))))


(deftest adsense-tags-render-for-public-pages
  (binding [core/*adsense-client* "ca-pub-1234567890123456"
            core/*adsense-post-slot* "1234567890"]
    (let [pages (core/site {:drafts? false})
          ja-html (rendered-page pages "/article/clojure-ecosystem.html")
          en-html (rendered-page pages "/article/en/clojure-ecosystem.html")
          privacy-html (rendered-page pages "/ja/privacy/index.html")
          not-found (rendered-page pages "/404.html")
          preview-path (first (filter #(str/starts-with? % "/preview/") (keys pages)))
          preview (rendered-page pages preview-path)]
      (doseq [html [ja-html en-html privacy-html]]
        (is (str/includes? html "name=\"google-adsense-account\""))
        (is (str/includes? html "content=\"ca-pub-1234567890123456\""))
        (is (str/includes? html "adsbygoogle.js?client=ca-pub-1234567890123456"))
        (is (str/includes? html "crossorigin=\"anonymous\"")))
      (is (re-find #"\.ad-slot\{[^}]*min-height:280px" ja-html))
      (is (str/includes? ja-html "class=\"ad-slot\""))
      (is (str/includes? ja-html ">広告</span>"))
      (is (< (str/index-of ja-html "class=\"sponsor-card\"") (str/index-of ja-html "class=\"ad-slot\"")))
      (is (< (str/index-of ja-html "class=\"ad-slot\"") (str/index-of ja-html "class=\"backlinks\"")))
      (is (str/includes? en-html "class=\"ad-slot\""))
      (is (str/includes? en-html ">Advertisements</span>"))
      (is (not (str/includes? privacy-html "class=\"ad-slot\"")))
      (is (some? not-found))
      (is (some? preview-path))
      (doseq [html [not-found preview]]
        (is (not (str/includes? html "adsbygoogle.js")))
        (is (not (str/includes? html "google-adsense-account")))
        (is (not (str/includes? html "class=\"ad-slot\"")))))))
