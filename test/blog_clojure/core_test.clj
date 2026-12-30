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
