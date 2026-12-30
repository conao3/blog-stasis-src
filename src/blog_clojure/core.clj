(ns blog-clojure.core
  (:require
    [clojure.data.json :as json]
    [clojure.java.io :as io]
    [clojure.java.shell :as shell]
    [blog-clojure.contributions :as contributions]
    [blog-clojure.oss-map :as oss-map]
    [blog-clojure.portfolio :as portfolio]
    [blog-clojure.privacy :as privacy]
    [blog-clojure.sites :as sites]
    [clojure.set :as set]
    [clojure.string :as str]
    [hiccup.page :as hiccup.page]
    [hiccup2.core :as hiccup]
    [ring.adapter.jetty :as jetty]
    [ring.middleware.content-type :as content-type]
    [ring.middleware.file :as file]
    [ring.middleware.not-modified :as not-modified]
    [ring.util.mime-type :as mime-type]
    [stasis.core :as stasis]))


(def blog-name "Conao3 Notes")
(def site-url "https://s.conao3.com")
(def site-description
  "conao3 の技術ブログ。Emacs Lisp、Lean 4、Clojure、Rust、Python、TypeScript で作ったものと調べたことを書いています。")
(def adsense-client "ca-pub-6967466971667895")
(def adsense-post-slot "7222965884")


(defn- valid-adsense-client
  [client]
  (when client
    (when-not (re-matches #"^ca-pub-\d{16}$" client)
      (throw (ex-info "Invalid AdSense client ID" {:value client})))
    client))


(defn ads-txt
  [client]
  (when-let [c (valid-adsense-client client)]
    (str "google.com, " (subs c 3) ", DIRECT, f08c47fec0942fa0\n")))


(def ^:dynamic *adsense-client*
  (valid-adsense-client (or adsense-client (not-empty (System/getenv "ADSENSE_CLIENT")))))


(def ^:dynamic *adsense-post-slot*
  (or adsense-post-slot (not-empty (System/getenv "ADSENSE_POST_SLOT"))))


(def stasis-config {:stasis/ignore-nil-pages? true})


(def markdown-extensions
  [(org.commonmark.ext.gfm.tables.TablesExtension/create)
   (org.commonmark.ext.gfm.strikethrough.StrikethroughExtension/create)
   (org.commonmark.ext.heading.anchor.HeadingAnchorExtension/create)])


(def markdown-parser
  (-> (org.commonmark.parser.Parser/builder) (.extensions markdown-extensions) .build))


(defn svg-dimensions
  [file]
  (let [head (let [text (slurp file)]
               (second (re-find #"(?s)<svg\b([^>]*)>" text)))
        parse-num (fn [s]
                    (when-let [[_ n] (and s (re-matches #"^\s*(\d+(?:\.\d+)?)(?:px)?\s*$" s))]
                      (let [v (Math/round (Double/parseDouble n))]
                        (when (pos? v) v))))
        w (some->> head (re-find #"\bwidth\s*=\s*\"([^\"]+)\"") second parse-num)
        h (some->> head (re-find #"\bheight\s*=\s*\"([^\"]+)\"") second parse-num)]
    (if (and w h)
      [w h]
      (when-let [[_ vb] (and head (re-find #"\bviewBox\s*=\s*\"([^\"]+)\"" head))]
        (let [parts (str/split (str/trim vb) #"[\s,]+")]
          (when (= 4 (count parts))
            (let [vw (parse-num (nth parts 2))
                  vh (parse-num (nth parts 3))]
              (when (and vw vh) [vw vh]))))))))


(defn raster-dimensions
  [file]
  (try
    (with-open [iis (javax.imageio.ImageIO/createImageInputStream file)]
      (when iis
        (let [readers (javax.imageio.ImageIO/getImageReaders iis)]
          (when (.hasNext readers)
            (let [reader (.next readers)]
              (try
                (.setInput reader iis true true)
                [(.getWidth reader 0) (.getHeight reader 0)]
                (finally
                  (.dispose reader))))))))
    (catch Exception _ nil)))


(def ^:private image-dimensions-cache (atom {}))

(defn image-dimensions
  [dest]
  (when (and dest (str/starts-with? dest "/img/"))
    (let [clean (str/replace dest #"[#?].*$" "")
          file (io/file (str "resources/public" clean))]
      (when (.isFile file)
        (let [sig [(.lastModified file) (.length file)]
              cached (get @image-dimensions-cache clean)]
          (if (and cached (= sig (:sig cached)))
            (:val cached)
            (let [dims (if (str/ends-with? (str/lower-case clean) ".svg")
                         (svg-dimensions file)
                         (raster-dimensions file))]
              (swap! image-dimensions-cache assoc clean {:sig sig :val dims})
              dims)))))))


(def lazy-image-attributes
  (reify org.commonmark.renderer.html.AttributeProviderFactory
    (create [_ _]
      (reify org.commonmark.renderer.html.AttributeProvider
        (setAttributes [_ node _ attributes]
          (when (instance? org.commonmark.node.Image node)
            (.put attributes "loading" "lazy")
            (.put attributes "decoding" "async")
            (when-let [[w h] (image-dimensions (.getDestination node))]
              (.put attributes "width" (str w))
              (.put attributes "height" (str h)))))))))


(defn link-images
  [node]
  (loop [child (.getFirstChild node)]
    (when child
      (let [next-child (.getNext child)]
        (when (or (instance? org.commonmark.node.Image child)
                  (instance? org.commonmark.node.Link child))
          (.setDestination child (str/replace (.getDestination child) #"^(\.\./)+resources/public/" "/")))
        (if (and (instance? org.commonmark.node.Image child)
                 (not (instance? org.commonmark.node.Link node)))
          (let [link (org.commonmark.node.Link. (.getDestination child) nil)]
            (.insertBefore child link)
            (.appendChild link child))
          (link-images child))
        (recur next-child))))
  node)


(defn inline-text
  [node]
  (cond
    (nil? node) ""
    (instance? org.commonmark.node.Text node) (.getLiteral node)
    (instance? org.commonmark.node.Code node) (.getLiteral node)
    :else (->> (take-while some? (iterate #(.getNext %) (.getFirstChild node)))
               (map inline-text)
               (apply str))))


(defn join-cjk-lines
  [node]
  (let [wide? #(re-matches #"[\p{IsHan}\p{IsHiragana}\p{IsKatakana}\p{InCJKSymbolsAndPunctuation}\p{InHalfwidthAndFullwidthForms}]" (str %))
        alnum? #(re-matches #"[\p{IsLatin}\p{Nd}]" (str %))]
    (loop [child (.getFirstChild node)]
      (when child
        (let [next-child (.getNext child)]
          (if (instance? org.commonmark.node.SoftLineBreak child)
            (let [before (last (inline-text (.getPrevious child)))
                  after (first (inline-text next-child))]
              (when (or (and (wide? before) (or (wide? after) (alnum? after)))
                        (and (alnum? before) (wide? after)))
                (.unlink child)))
            (join-cjk-lines child))
          (recur next-child)))))
  node)


(defn node-worker
  [script]
  (delay
    (let [process (-> (ProcessBuilder. ["node" script])
                      (.redirectError java.lang.ProcessBuilder$Redirect/INHERIT)
                      .start)]
      {:script script
       :process process
       :writer (io/writer (.getOutputStream process))
       :reader (io/reader (.getInputStream process))})))


(defn node-request
  [worker request]
  (let [{:keys [script process writer reader]} @worker
        stopped (fn [cause]
                  (let [exit (when (.waitFor process 5 java.util.concurrent.TimeUnit/SECONDS)
                               (.exitValue process))]
                    (ex-info (str "Node worker stopped: " script
                                  " (exit code " (or exit "unknown") ", see stderr above; run `npm ci` if a package is missing)")
                             {:script script :exit exit}
                             cause)))]
    (locking worker
      (let [line (try
                   (.write writer (str (json/write-str request) "\n"))
                   (.flush writer)
                   (.readLine reader)
                   (catch java.io.IOException e
                     (throw (stopped e))))]
        (when-not line
          (throw (stopped nil)))
        (json/read-str line :key-fn keyword)))))


(def highlighter (node-worker "bin/highlight.mjs"))
(def og-image-renderer (node-worker "bin/og-image.mjs"))


(def ^:private highlight-cache (atom {}))
(def ^:private og-image-cache (atom {}))


(defn highlight
  [lang code]
  (let [code (str/replace code #"\n$" "")
        k [lang code]]
    (if-let [cached (get @highlight-cache k)]
      cached
      (let [html (:html (node-request highlighter {:lang lang :code code}))]
        (swap! highlight-cache assoc k html)
        html))))


(defn og-image
  [{:keys [title date]}]
  (let [k [title date]]
    (if-let [cached (get @og-image-cache k)]
      cached
      (let [png (.decode (java.util.Base64/getDecoder)
                         (:png (node-request og-image-renderer {:title title :date date :site blog-name :host (.getHost (java.net.URI. site-url))})))]
        (swap! og-image-cache assoc k png)
        png))))


(def highlighted-code-blocks
  (reify org.commonmark.renderer.html.HtmlNodeRendererFactory
    (create [_ context]
      (reify org.commonmark.renderer.NodeRenderer
        (getNodeTypes [_] #{org.commonmark.node.FencedCodeBlock})
        (render [_ node]
          (let [writer (.getWriter context)]
            (.line writer)
            (.raw writer (highlight (first (str/split (or (.getInfo node) "") #"\s+")) (.getLiteral node)))
            (.line writer)))))))


(def markdown-renderer
  (-> (org.commonmark.renderer.html.HtmlRenderer/builder)
      (.extensions markdown-extensions)
      (.attributeProviderFactory lazy-image-attributes)
      (.nodeRendererFactory highlighted-code-blocks)
      .build))


(def stylesheets
  ["resources/public/assets/modern-css-reset.css"
   "generated/spectrum/color-palette.css"
   "generated/spectrum/semantic-color-palette.css"
   "generated/spectrum/color-aliases.css"
   "generated/spectrum/layout.css"
   "generated/spectrum/typography.css"
   "resources/public/assets/index.css"])


(defn prune-custom-properties
  [css]
  (let [declaration #"(?m)^--([\w-]+):(.*);$"
        definitions (into {} (map (fn [[_ k v]] [k v]) (re-seq declaration css)))
        references #(map second (re-seq #"var\(--([\w-]+)" %))
        used (loop [used #{}
                    pending (references (str/replace css declaration ""))]
               (if-let [[k & more] (seq pending)]
                 (if (used k)
                   (recur used more)
                   (recur (conj used k) (concat more (references (get definitions k "")))))
                 used))]
    (str/replace css declaration #(if (used (nth % 1)) (first %) ""))))


(defn minify-css
  [css]
  (-> css
      (str/replace #"/\*[\s\S]*?\*/" "")
      (str/replace #"\s+" " ")
      (str/replace #"\s*([{};,])\s*" "$1")
      (str/replace #":\s+" ":")
      (str/replace #";\}" "}")
      str/trim))


(defn inline-style
  []
  (->> (map slurp stylesheets)
       (str/join "\n")
       prune-custom-properties
       minify-css))


(def speculation-rules
  ;; Only explicit visits should count towards sponsor referrals.
  (json/write-str
    {:prerender [{:where {:and [{:href_matches "/*"}
                                {:not {:selector_matches ".sponsor-card"}}]}
                  :eagerness "moderate"}]}))


(defn paragraph-text
  [paragraph]
  (->> (tree-seq #(and (some? %) (not (instance? org.commonmark.node.Image %)))
                 #(take-while some? (iterate (fn [node] (.getNext node)) (.getFirstChild %)))
                 paragraph)
       (keep #(cond
                (instance? org.commonmark.node.Text %) (.getLiteral %)
                (instance? org.commonmark.node.Code %) (.getLiteral %)
                (and (instance? org.commonmark.node.Link %)
                     (nil? (.getFirstChild %))) (.getDestination %)
                (instance? org.commonmark.node.SoftLineBreak %) " "))
       (apply str)
       (#(str/replace % #"\s+" " "))
       str/trim))


(defn truncate-description
  [text lang]
  (let [limit (if (= lang "en") 158 120)]
    (cond
      (str/blank? text) nil
      (<= (count text) limit) text
      (= lang "en")
      (let [cut (subs text 0 (dec limit))
            sp (.lastIndexOf cut " ")
            trimmed (if (> sp (quot limit 2)) (subs cut 0 sp) cut)]
        (str (str/replace trimmed #"[,;:\s]+$" "") "…"))
      :else
      (str (subs text 0 (dec limit)) "…"))))


(defn markdown-description
  ([document] (markdown-description document nil))
  ([document lang]
   (let [min-len (if (= lang "en") 100 80)
         paragraphs (->> (tree-seq some?
                                   #(take-while some? (iterate (fn [node] (.getNext node)) (.getFirstChild %)))
                                   document)
                         (filter #(instance? org.commonmark.node.Paragraph %))
                         (map paragraph-text)
                         (remove str/blank?))
         text (loop [acc ""
                     [p & more] paragraphs]
                (cond
                  (nil? p) acc
                  (str/blank? acc) (if (and (seq more) (< (count p) min-len))
                                     (recur p more)
                                     p)
                  :else (let [sep (if (re-find #"[。！？]$" acc) "" " ")
                              combined (str acc sep p)]
                          (if (and (seq more) (< (count combined) min-len))
                            (recur combined more)
                            combined))))]
     (truncate-description text lang))))


(defn demote-headings
  [document]
  (doseq [node (tree-seq some?
                         #(take-while some? (iterate (fn [node] (.getNext node)) (.getFirstChild %)))
                         document)
          :when (instance? org.commonmark.node.Heading node)]
    (.setLevel node (min 6 (inc (.getLevel node)))))
  document)


(defn parse-markdown
  [s]
  (let [[header body] (str/split s #"\n\n" 2)
        metadata (->> (str/split-lines header)
                      (keep #(re-matches #"(\w+):\s*(.*)" %))
                      (map (fn [[_ k v]] [(keyword (str/lower-case k)) v]))
                      (into {}))
        document (join-cjk-lines (.parse markdown-parser (or body "")))]
    {:metadata metadata
     :description (or (some-> (:summary metadata) (str/replace #"\s+" " ") str/trim not-empty)
                      (markdown-description document (:lang metadata)))
     :html (.render markdown-renderer (link-images (demote-headings document)))}))


(defn slurp-binary-directory
  [dir re]
  (->> (file-seq (io/file dir))
       (filter (fn [file] (and (.isFile file) (re-find re (.getName file)))))
       (map (fn [file]
              (let [relative-path (subs (.getPath file) (count dir))
                    path (str "/" (clojure.string/replace relative-path #"^[\\/]+" ""))]
                [path (with-open [in (io/input-stream file)]
                        (let [out (java.io.ByteArrayOutputStream.)]
                          (io/copy in out)
                          (.toByteArray out)))])))
       (into {})))


(defn page-href
  [path]
  (str/replace path #"(index)?\.html$" ""))


(defn page-url
  [path]
  (str site-url (page-href path)))


(defn og-image-path
  [path]
  (str "/og" (str/replace path #"\.html$" ".png")))


(defn rfc3339
  [datetime]
  (let [s (str/replace datetime " " "T")
        local (java.time.LocalDateTime/parse
                (cond
                  (re-matches #"\d{4}-\d{2}-\d{2}" s) (str s "T00:00")
                  :else (subs s 0 (min 19 (count s)))))
        zone (if (neg? (compare s "2026-04-01")) "Asia/Tokyo" "America/Toronto")]
    (.format (.atZone local (java.time.ZoneId/of zone))
             java.time.format.DateTimeFormatter/ISO_OFFSET_DATE_TIME)))


(defn markdown-path
  [path]
  (str/replace path #"\.html$" ".md"))


(defn org-path
  [path]
  (str/replace path #"\.html$" ".org"))


(defn preview-path
  [source-path]
  (str "/preview" source-path ".html"))


(def repo-url "https://github.com/conao3/blog-stasis-src")


(defn git-revision
  []
  (let [{:keys [exit out]} (shell/sh "git" "rev-parse" "HEAD")]
    (if (zero? exit) (str/trim out) "master")))


(def org-source-files
  ["contents.org" "articles.org"])


(defn org-file-subtrees
  [file text]
  (let [lines (vec (str/split text #"\n" -1))
        starts (keep-indexed (fn [i line] (when (str/starts-with? line "* ") i)) lines)]
    (->> (map vector starts (concat (rest starts) [(count lines)]))
         (keep (fn [[start end]]
                 (let [end (loop [end end]
                             (if (and (> end (inc start)) (str/blank? (lines (dec end)))) (recur (dec end)) end))
                       drawer (take-while #(not (re-matches #"(?i):end:\s*" %)) (subvec lines (inc start) end))
                       file-name (some #(second (re-matches #"(?i):export_file_name:\s*generated/contents(/\S+?)(?:\.md)?\s*" %)) drawer)]
                   (when file-name
                     {:path (str file-name ".html")
                      :file file
                      :text (str (str/join "\n" (subvec lines start end)) "\n")
                      :lines [(inc start) end]})))))))


(defn org-subtrees
  ([]
   (org-subtrees (keep (fn [file]
                         (when (.exists (io/file file))
                           [file (slurp file)]))
                       org-source-files)))
  ([files]
   (->> files
        (mapcat (fn [[file text]] (org-file-subtrees file text)))
        (group-by :path)
        (#(update-vals % (fn [[subtree & more :as subtrees]]
                           (when more
                             (throw (ex-info (str "Duplicate export_file_name: " (:path subtree)
                                                  " (" (str/join ", " (map (fn [{:keys [file lines]}] (str file ":" (first lines))) subtrees)) ")")
                                             {:path (:path subtree) :files (mapv :file subtrees)})))
                           subtree))))))


(defn source-github-url
  [revision file [start end]]
  (str repo-url "/blob/" revision "/" file "?plain=1#L" start "-L" end))


(def article-path-pattern
  #"^/article/(?:en/)?([a-z0-9][a-z0-9-]*)\.html$")


(def reserved-article-slugs
  #{"index" "en"})


(defn article-path?
  [path]
  (str/starts-with? path "/article/"))


(defn validate-article-path
  [path]
  (let [[_ slug] (re-matches article-path-pattern path)]
    (when-not slug
      (throw (ex-info (str "Invalid article path: " path
                           " (expected generated/contents/article/<slug>.md or generated/contents/article/en/<slug>.md with <slug> matching [a-z0-9][a-z0-9-]*)")
                      {:path path})))
    (when (reserved-article-slugs slug)
      (throw (ex-info (str "Reserved article slug: " slug " in " path) {:path path :slug slug})))
    path))


(def metadata-date-pattern
  #"\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?")


(defn validate-entry-metadata
  "Check the header of the post or article at PATH.
  A draft may omit its title and dates."
  [path {:keys [title date updated draft]}]
  (let [fail (fn [message] (throw (ex-info (str message ": " path) {:path path})))
        draft? (= "true" (some-> draft str/lower-case))]
    (doseq [[field value] [["Date" date] ["Updated" updated]]
            :when value]
      (when-not (and (re-matches metadata-date-pattern value)
                     (try (rfc3339 value)
                          (catch java.time.format.DateTimeParseException _ nil)))
        (fail (str "Invalid " field " (expected YYYY-MM-DD or YYYY-MM-DD HH:MM, got " (pr-str value) ")"))))
    (when-not draft?
      (when (str/blank? title)
        (fail "Missing Title"))
      (when-not (or date (and updated (article-path? path)))
        (fail (if (article-path? path) "Missing Date or Updated" "Missing Date"))))
    path))


(defn content-entry?
  [page]
  (or (:post? page) (:article? page)))


(def author
  {"@type" "Person"
   "name" "conao3"
   "url" (str site-url (portfolio/urls :en))
   "image" (str site-url "/assets/icon.jpg")
   "jobTitle" "Software Engineer"
   "sameAs" ["https://github.com/conao3"
             "https://x.com/conao_3"
             "https://www.linkedin.com/in/conao3/"
             portfolio/tech-book-fest]})


(defn decode-tex
  [s]
  (str/trim (String. (.decode (java.util.Base64/getDecoder) s) "UTF-8")))


(defn split-fenced-code
  "Split Markdown into [code? text] segments that concatenate back to BODY.
  The newline after a closing fence starts the next segment.
  A fence without a closing line runs to the end, as in CommonMark."
  [body]
  (loop [[line & more] (re-seq #"[^\n]*\n|[^\n]+" body)
         fence nil
         code? false
         current []
         segments []]
    (let [flush-segment #(cond-> segments (seq current) (conj [code? (apply str current)]))]
      (cond
        (nil? line)
        (flush-segment)

        fence
        (let [[_ closing] (re-matches #"\s*(`{3,}|~{3,})\s*" line)]
          (if (and closing (= (first closing) (first fence)) (<= (count fence) (count closing)))
            (recur more nil false
                   (if (str/ends-with? line "\n") ["\n"] [])
                   (conj segments [true (str (apply str current) (str/trim-newline line))]))
            (recur more fence true (conj current line) segments)))

        :else
        (if-let [[_ backticks tildes] (re-matches #"(?s)\s*(?:(`{3,})[^`]*|(~{3,}).*)" line)]
          (recur more (or backticks tildes) true [line] (flush-segment))
          (recur more nil false (conj current line) segments))))))


(defn plain-markdown-prose
  [text]
  (-> text
      (str/replace #"<div class=\"github-card\" data-repo=\"([^\"]+)\"><a href=\"([^\"]+)\">.*?(?:<span class=\"github-card-description\">(.*?)</span>.*?)?</a></div>"
                   (fn [[_ repo href description]]
                     (str "[" repo "](" href ")" (when description (str ": " description)))))
      (str/replace #"<div class=\"tweet-card\"><a href=\"([^\"]+)\">.*?<span class=\"tweet-card-author\"><strong>[^<]*</strong><span>([^<]+)</span></span>.*?((?:<span class=\"tweet-card-text\">.*?</span>)*)(?:<span class=\"tweet-card-media\".*?)?<time .*?</a></div>"
                   (fn [[_ href user texts]]
                     (let [paragraphs (map second (re-seq #"<span class=\"tweet-card-text\">(.*?)</span>" texts))]
                       (str "[" user "](" href ")" (when (seq paragraphs) (str ": " (str/join "\n\n" paragraphs)))))))
      (str/replace #"<div class=\"youtube-card\" data-id=\"[^\"]+\"><a href=\"([^\"]+)\">.*?(?:<span class=\"youtube-card-title\">(.*?)</span>.*?)?</a></div>"
                   (fn [[_ href title]]
                     (str "[" (or title "YouTube") "](" href ")")))
      (str/replace #"<div class=\"speakerdeck-card\"(?: data-id=\"[^\"]+\")?><a href=\"([^\"]+)\">.*?(?:<span class=\"speakerdeck-card-title\">(.*?)</span>.*?)?</a></div>"
                   (fn [[_ href title]]
                     (str "[" (or title "Speaker Deck") "](" href ")")))
      (str/replace #"<div class=\"sanlab-embed[^\"]*\"><iframe [^>]*title=\"([^\"]+)\"[^>]*></iframe><div class=\"sanlab-embed-footer\"><a href=\"([^\"]+)\"[^>]*>.*?</a></div></div>"
                   (fn [[_ title href]]
                     (str "[" title "](" (str/replace href "&amp;" "&") ")")))
      (str/replace #"<(?:span|div) class=\"math display\" data-tex=\"([^\"]*)\"></(?:span|div)>"
                   (fn [[_ tex]] (str "$$" (decode-tex tex) "$$")))
      (str/replace #"<span class=\"math\" data-tex=\"([^\"]*)\"></span>"
                   (fn [[_ tex]] (str "$" (decode-tex tex) "$")))
      (str/replace #"<span class=\"footnote\">(?:<sup>, </sup>)?<sup><button [^>]*>(\d+)</button></sup><span class=\"footnote-body\"[^>]*>.*?</span></span>"
                   "[^$1]")
      (str/replace #"(?m)^<sup><a id=\"fn\.(\d+)\" href=\"#fnr\.\d+\">\d+</a></sup> " "[^$1]: ")
      (str/replace #"\]\((?:\.\./)+resources/public/" (str "](" site-url "/"))
      (str/replace #"\]\(/" (str "](" site-url "/"))
      (str/replace #"\n{3,}" "\n\n")))


(defn plain-markdown
  "Rewrite cards, math, footnotes and site links as plain Markdown.
  Fenced code is kept as written."
  [body]
  (->> (split-fenced-code body)
       (map (fn [[code? text]] (if code? text (plain-markdown-prose text))))
       (apply str)
       str/trim))


(defn tag-path
  [tag]
  (str "/tags/" tag ".html"))


(defn tag-feed-path
  ([tag]
   (str "/tags/" tag ".xml"))
  ([tag lang]
   (str "/tags/" tag "." lang ".xml")))


(defn parse-tags
  [s]
  (let [tags (some-> s str/trim not-empty (str/split #"\s+"))]
    (doseq [tag tags]
      (when-not (re-matches #"[a-z0-9-]+" tag)
        (throw (ex-info (str "Invalid tag: " tag) {:tag tag}))))
    (vec tags)))


(defn post-markdown
  [{:keys [title date updated url tags lang backlinks]} body]
  (str "# " title "\n\n"
       (when date (str "Date: " date "\n"))
       (when updated (str "Updated: " updated "\n"))
       (when (seq tags) (str "Tags: " (str/join ", " tags) "\n"))
       "URL: " url "\n"
       "Author: conao3\n\n"
       (plain-markdown (oss-map/plain-markdown-canvas-maps body lang))
       (when (seq backlinks)
         (str "\n\n## " (if (= lang "en") "Referenced by" "この記事へのリンク") "\n\n"
              (str/join "\n"
                        (map (fn [{:keys [path title date updated]}]
                               (str "- " (or date updated) " [" title "](" site-url (markdown-path path) ")"))
                             backlinks))))
       "\n"))


(defn post-list-markdown
  ([posts]
   (post-list-markdown posts :date))
  ([posts date-fn]
   (->> posts
        (map (fn [[path page]]
               (str "- " (date-fn page) " [" (:title page) "](" site-url (markdown-path path) ")")))
        (str/join "\n"))))


(defn article-date
  [page]
  (or (:updated page) (:date page)))


(defn single-line
  [text]
  (some-> text (str/replace #"\s+" " ") str/trim not-empty))


(defn summary-list-markdown
  ([posts]
   (summary-list-markdown posts :date))
  ([posts date-fn]
   (->> posts
        (map (fn [[path page]]
               (str "- " (date-fn page) " [" (:title page) "](" site-url (markdown-path path) ")"
                    (when-let [description (single-line (:description page))]
                      (str ": " description)))))
        (str/join "\n"))))


(defn articles-markdown-section
  [articles]
  (when (seq articles)
    (str "## Articles\n\n"
         (post-list-markdown articles article-date) "\n\n")))


(defn index-markdown
  [posts articles]
  (str "# " blog-name "\n\n"
       "conao3 の技術ブログです。Emacs Lisp、Lean 4、Clojure、Rust、Python、TypeScript などで作ったものと調べたことを日本語で書いています。\n\n"
       "- Portfolio (English): " site-url (portfolio/urls :en) "\n"
       "- ポートフォリオ: " site-url (portfolio/urls :ja) "\n"
       "- OSS Contributions (English): " site-url (contributions/urls :en) "\n"
       "- OSS コントリビューション: " site-url (contributions/urls :ja) "\n"
       "- サイト: " site-url sites/url "\n"
       "- Privacy Policy (English): " site-url (privacy/urls :en) "\n"
       "- プライバシーポリシー: " site-url (privacy/urls :ja) "\n"
       "- Articles: " site-url "/article/\n"
       "- GitHub: https://github.com/conao3\n"
       "- X: https://x.com/conao_3\n"
       "- Sitemap: " site-url "/sitemap.xml\n\n"
       "各記事は、記事の URL に `Accept: text/markdown` を付けて取るか、末尾に `.md` を付けた URL で Markdown として読めます。\n\n"
       (articles-markdown-section articles)
       "## Blogs\n\n"
       (post-list-markdown posts) "\n"))


(defn tool-sites
  []
  (filter #(and (:url %)
                (or (str/starts-with? (:url %) (str site-url "/tools/"))
                    (str/starts-with? (:url %) (str site-url "/games/"))))
          sites/sites))


(defn tools-markdown
  []
  (->> (tool-sites)
       (map (fn [{:keys [name url text]}] (str "- [" name "](" url "): " text)))
       (str/join "\n")))


(defn llms-txt
  [posts articles]
  (str "# " blog-name "\n\n"
       "> conao3 の個人の技術ブログ。Emacs Lisp のパッケージ (leaf.el など)、Lean 4 で証明した関数を他の言語から呼ぶライブラリ (lean-leanfran)、Clojure、Rust、Python、TypeScript での開発の記録を日本語で書いている。\n\n"
       "## When to use\n\n"
       "- conao3 が作った OSS (leaf.el、ox-zenn、lean-clj、lean-rs、lean-py、awsr、plamo-tr-local など) の使い方、設計、作った理由を調べるとき。\n"
       "- Emacs の設定と Emacs Lisp、Lean 4 での証明と他の言語からの呼び出し、Rust、Python、Clojure のツール作りについて、日本語の実例を探すとき。\n"
       "- conao3 の経歴や活動を確かめるとき (Portfolio のページ)。\n\n"
       "## How to read\n\n"
       "- 記事の URL に `Accept: text/markdown` を付けて GET すると Markdown が返る。末尾に `.md` を付けた URL でも同じ Markdown を取れる。\n"
       "- 全公開記事の Markdown 本文を 1 ファイルにまとめた完全版は " site-url "/llms-full.txt にある。\n"
       "- 全ページの一覧は " site-url "/sitemap.xml にある。\n\n"
       "## Pages\n\n"
       "- [Portfolio (English)](" site-url (portfolio/urls :en) ")\n"
       "- [ポートフォリオ](" site-url (portfolio/urls :ja) ")\n"
       "- [OSS Contributions (English)](" site-url (contributions/urls :en) ")\n"
       "- [OSS コントリビューション](" site-url (contributions/urls :ja) ")\n"
       "- [サイト](" site-url sites/url ")\n"
       "- [Privacy Policy](" site-url (privacy/urls :en) ")\n"
       "- [プライバシーポリシー](" site-url (privacy/urls :ja) ")\n"
       "- [Articles](" site-url "/article/)\n\n"
       "## Tools\n\n"
       (tools-markdown) "\n\n"
       (when (seq articles)
         (str "## Articles\n\n"
              (summary-list-markdown articles article-date) "\n\n"))
       "## Blogs\n\n"
       (summary-list-markdown posts) "\n"))


(defn llms-full-txt
  [posts articles]
  (let [entries (concat articles posts)]
    (str "# " blog-name " (Full Markdown Export)\n\n"
         "> Index: " site-url "/llms.txt\n"
         "> Sitemap: " site-url "/sitemap.xml\n\n"
         (str/join "\n---\n\n"
                   (map (fn [[_ page]] (post-markdown page (:source page))) entries)))))


(def not-found-markdown
  (str "# 404 Not Found\n\n"
       "お探しのページは、移動したか削除された可能性があります。\n"
       "The page you are looking for may have been moved or deleted.\n\n"
       "- Home: " site-url "/\n"
       "- Sitemap: " site-url "/sitemap.xml\n"
       "- llms.txt: " site-url "/llms.txt\n"))


(defn xml-escape
  [s]
  (-> (str s)
      (str/replace "&" "&amp;")
      (str/replace "<" "&lt;")
      (str/replace ">" "&gt;")
      (str/replace "\"" "&quot;")))


(defn absolutize-site-urls
  [html]
  (str/replace html #"(?i)\b(href|src)=\"/(?!/)" (str "$1=\"" site-url "/")))


(defn simplify-feed-cards
  [html]
  (-> html
      (str/replace #"(?s)<div class=\"github-card\" data-repo=\"([^\"]+)\"><a href=\"([^\"]+)\">.*?(?:<span class=\"github-card-description\">(.*?)</span>.*?)?</a></div>"
                   (fn [[_ repo href description]]
                     (str "<p><a href=\"" href "\">" (xml-escape repo) "</a>"
                          (when (seq description) (str ": " description))
                          "</p>")))
      (str/replace #"(?s)<div class=\"(?:tweet|youtube)-card\"[^>]*><a href=\"([^\"]+)\">.*?</a></div>"
                   (fn [[_ href]]
                     (str "<p><a href=\"" href "\">" (xml-escape href) "</a></p>")))))


(defn first-image-block
  [html]
  (or (second (re-find #"(?is)(<p>\s*(?:<a\b[^>]*>)?\s*<img\b[^>]*>\s*(?:</a>)?\s*</p>)" (or html "")))
      (when-let [img (second (re-find #"(?is)(<img\b[^>]*>)" (or html "")))]
        (str "<p>" img "</p>"))))


(defn feed-content-html
  [{:keys [raw-html url lang path title description]}]
  (when (or (seq raw-html) (seq description))
    (let [raw (or raw-html "")
          parts (str/split raw #"(?i)<h2\b" 2)
          has-h2? (> (count parts) 1)
          lead-raw (simplify-feed-cards (str/trim (first parts)))
          lead (if (and (not has-h2?) (> (count lead-raw) 1600))
                 (let [ps (take 3 (re-seq #"(?is)<p\b[^>]*>.*?</p>" lead-raw))]
                   (if (seq ps) (str/join "\n" ps) lead-raw))
                 lead-raw)
          lead (if (seq lead)
                 lead
                 (when (seq description)
                   (str "<p>" (xml-escape description) "</p>")))
          has-img? (boolean (re-find #"(?i)<img\b" (or lead "")))
          extra-img (when-not has-img?
                      (or (first-image-block raw)
                          (when path
                            (str "<p><a href=\"" (xml-escape url) "\"><img src=\""
                                 (xml-escape (str site-url (og-image-path path)))
                                 "\" alt=\"" (xml-escape (or title ""))
                                 "\" width=\"1200\" height=\"630\"/></a></p>"))))
          more-label (if (= lang "en")
                       (str "Read the full post on " blog-name)
                       (str "続きを " blog-name " で読む"))
          more-link (str "<p><a href=\"" (xml-escape url) "\">" more-label "</a></p>")]
      (->> [lead extra-img more-link]
           (remove str/blank?)
           (str/join "\n")
           absolutize-site-urls))))


(defn atom-feed
  ([posts]
   (atom-feed posts {:title blog-name
                     :subtitle site-description
                     :id (str site-url "/")
                     :alternate-url (str site-url "/")
                     :self-url (str site-url "/feed.xml")
                     :lang "ja"}))
  ([posts {:keys [title subtitle id alternate-url self-url lang]}]
   (let [entries (take 30 posts)]
     (str "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
          "<?xml-stylesheet type=\"text/css\" href=\"/assets/feed.css\"?>\n"
          "<feed xmlns=\"http://www.w3.org/2005/Atom\" xml:lang=\"" (or lang "ja") "\">\n"
          "  <title>" (xml-escape title) "</title>\n"
          "  <subtitle>" (xml-escape subtitle) "</subtitle>\n"
          "  <id>" (xml-escape id) "</id>\n"
          "  <link rel=\"alternate\" type=\"text/html\" href=\"" (xml-escape alternate-url) "\"/>\n"
          "  <link rel=\"self\" type=\"application/atom+xml\" href=\"" (xml-escape self-url) "\"/>\n"
          "  <updated>" (->> entries (map (fn [[_ {:keys [datetime updated-datetime]}]] (rfc3339 (or updated-datetime datetime)))) sort last) "</updated>\n"
          "  <author><name>conao3</name><uri>" site-url (portfolio/urls :en) "</uri></author>\n"
          "  <icon>" site-url "/assets/icon.jpg</icon>\n"
          (->> entries
               (map (fn [[_ {:keys [title url datetime updated-datetime description lang] :as page}]]
                      (let [content (feed-content-html page)]
                        (str "  <entry>\n"
                             "    <title>" (xml-escape title) "</title>\n"
                             "    <id>" url "</id>\n"
                             "    <link rel=\"alternate\" type=\"text/html\" href=\"" url "\"/>\n"
                             "    <published>" (rfc3339 datetime) "</published>\n"
                             "    <updated>" (rfc3339 (or updated-datetime datetime)) "</updated>\n"
                             (when description (str "    <summary xml:lang=\"" (or lang "ja") "\">" (xml-escape description) "</summary>\n"))
                             (when content (str "    <content type=\"html\" xml:lang=\"" (or lang "ja") "\">" (xml-escape content) "</content>\n"))
                             "  </entry>\n"))))
               (apply str))
          "</feed>\n"))))


(defn site-feed-entries
  [posts]
  (let [ja-posts (filter (fn [[_ page]] (= (or (:lang page) "ja") "ja")) posts)
        en-posts (filter (fn [[_ page]] (= (:lang page) "en")) posts)]
    (cond-> [{:path "/feed.xml"
              :title blog-name
              :subtitle site-description
              :id (str site-url "/")
              :alternate-url (str site-url "/")
              :lang "ja"
              :posts posts}]
      (seq ja-posts)
      (conj {:path "/feed.ja.xml"
             :title (str blog-name " (日本語)")
             :subtitle "conao3 の技術ブログ (日本語記事)。"
             :id (str site-url "/feed.ja.xml")
             :alternate-url (str site-url "/?lang=ja")
             :lang "ja"
             :posts ja-posts})
      (seq en-posts)
      (conj {:path "/feed.en.xml"
             :title (str blog-name " (English)")
             :subtitle "Technical blog by conao3. English posts on Emacs Lisp, Lean 4, Clojure, Rust, Python, and TypeScript."
             :id (str site-url "/feed.en.xml")
             :alternate-url (str site-url "/?lang=en")
             :lang "en"
             :posts en-posts}))))


(defn site-feeds
  [posts]
  (into {}
        (for [{:keys [path title subtitle id alternate-url lang posts]} (site-feed-entries posts)]
          [path (atom-feed posts {:title title
                                  :subtitle subtitle
                                  :id id
                                  :alternate-url alternate-url
                                  :self-url (str site-url path)
                                  :lang lang})])))


(defn sitemap-xml
  [pages]
  (str "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
       "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:xhtml=\"http://www.w3.org/1999/xhtml\">\n"
       (->> pages
            (remove (fn [[_ page]] (or (:not-found? page) (:preview? page) (:robots page))))
            (sort-by first)
            (map (fn [[path {:keys [date updated alternates]}]]
                   (str "  <url><loc>" (page-url path) "</loc>"
                        (when-let [lastmod (or updated date)] (str "<lastmod>" lastmod "</lastmod>"))
                        (apply str
                               (for [[hreflang href] alternates]
                                 (str "<xhtml:link rel=\"alternate\" hreflang=\"" (xml-escape hreflang)
                                      "\" href=\"" (xml-escape (str site-url href)) "\"/>")))
                        "</url>\n")))
            (apply str))
       "</urlset>\n"))


(def ai-user-agents
  ["GPTBot" "OAI-SearchBot" "ChatGPT-User" "ClaudeBot" "Claude-User" "Claude-SearchBot"
   "PerplexityBot" "Perplexity-User" "Google-Extended" "Applebot-Extended" "CCBot"])


(def robots-txt
  (str "User-agent: *\n"
       "Content-Signal: search=yes, ai-input=yes, ai-train=no\n"
       "Disallow: /support/\n"
       "Allow: /\n\n"
       (->> ai-user-agents
            (map #(str "User-agent: " % "\n"))
            (apply str))
       "Content-Signal: search=yes, ai-input=yes, ai-train=no\n"
       "Disallow: /support/\n"
       "Allow: /\n\n"
       "Sitemap: " site-url "/sitemap.xml\n"
       (apply str (map #(str "Sitemap: " (:url %) "sitemap.xml\n")
                       (tool-sites)))))


(defn json-ld
  [path {:keys [title description lang date datetime updated-datetime post? article? contributions? og-type tags]}]
  (cond
    (= path "/index.html")
    {"@context" "https://schema.org"
     "@graph" [{"@type" "WebSite"
                "name" blog-name
                "url" (str site-url "/")
                "inLanguage" "ja"
                "description" site-description
                "author" author}
               (assoc author "description" (get-in portfolio/pages [:en :description]))]}

    contributions?
    {"@context" "https://schema.org"
     "@type" "CollectionPage"
     "name" title
     "description" description
     "url" (page-url path)
     "inLanguage" lang
     "dateModified" date
     "author" author}

    post?
    {"@context" "https://schema.org"
     "@graph" [(cond-> {"@type" "BlogPosting"
                           "headline" title
                           "description" description
                           "url" (page-url path)
                           "mainEntityOfPage" (page-url path)
                           "datePublished" (rfc3339 datetime)
                           "inLanguage" (or lang "ja")
                           "image" (str site-url (og-image-path path))
                           "isPartOf" {"@type" "Blog" "name" blog-name "url" (str site-url "/")}
                           "author" author
                           "publisher" author}
                 updated-datetime (assoc "dateModified" (rfc3339 updated-datetime))
                 (seq tags) (assoc "keywords" tags))
               {"@type" "BreadcrumbList"
                "itemListElement" [{"@type" "ListItem" "position" 1 "name" blog-name "item" (str site-url "/")}
                                   {"@type" "ListItem" "position" 2 "name" title "item" (page-url path)}]}]}

    article?
    {"@context" "https://schema.org"
     "@graph" [(cond-> {"@type" "Article"
                           "headline" title
                           "description" description
                           "url" (page-url path)
                           "mainEntityOfPage" (page-url path)
                           "dateModified" (rfc3339 (or updated-datetime datetime))
                           "inLanguage" (or lang "ja")
                           "image" (str site-url (og-image-path path))
                           "isPartOf" {"@type" "WebSite" "name" blog-name "url" (str site-url "/")}
                           "author" author
                           "publisher" author}
                 datetime (assoc "datePublished" (rfc3339 datetime))
                 (seq tags) (assoc "keywords" tags))
               {"@type" "BreadcrumbList"
                "itemListElement" [{"@type" "ListItem" "position" 1 "name" blog-name "item" (str site-url "/")}
                                   {"@type" "ListItem" "position" 2 "name" "Articles" "item" (page-url "/article/index.html")}
                                   {"@type" "ListItem" "position" 3 "name" title "item" (page-url path)}]}]}

    (= og-type "profile")
    {"@context" "https://schema.org"
     "@type" "ProfilePage"
     "url" (page-url path)
     "inLanguage" lang
     "mainEntity" (assoc author "description" description)}))


(def og-locales
  {"ja" "ja_JP" "en" "en_US"})


(def feed-icon
  "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"5\" cy=\"19\" r=\"2.5\"/><path d=\"M2.5 9.5a12 12 0 0 1 12 12h-3a9 9 0 0 0-9-9z\"/><path d=\"M2.5 2.5a19 19 0 0 1 19 19h-3a16 16 0 0 0-16-16z\"/></svg>")


(def external-link
  (re-pattern (str "<a (?![^>]*\\btarget=)([^>]*\\bhref=\"https?://(?!"
                   (java.util.regex.Pattern/quote (str/replace site-url #"^https?://" ""))
                   "[/\"])[^\"]*\"[^>]*)>")))


(defn open-external-links-in-new-tab
  [html]
  (str/replace html external-link "<a $1 target=\"_blank\" rel=\"noopener noreferrer\">"))


(defn- adsense-eligible?
  [page]
  (and *adsense-client*
       (not (or (:not-found? page)
                (:preview? page)
                (:draft? page)
                (and (:robots page) (str/includes? (:robots page) "noindex"))))))


(defn render-page
  [path {:keys [title body description lang og-type draft? portfolio-href contributions-href not-found? preview? robots markdown? post? article? datetime updated-datetime alternates feeds inline-css] :as page}]
  (open-external-links-in-new-tab
   (hiccup.page/html5 {:lang (or lang "ja")}
                     [:head
                      [:meta {:http-equiv "Content-Type" :content "text/html; charset=utf-8"}]
                      [:meta {:name "viewport" :content "width=device-width,initial-scale=1"}]
                      [:title (if (= title blog-name) blog-name (format "%s - %s" title blog-name))]
                      [:meta {:name "author" :content "conao3"}]
                      [:meta {:name "theme-color" :content "#111111"}]
                      [:link {:rel "icon" :href "/assets/icon.jpg"}]
                      [:link {:rel "icon" :href "/favicon.ico" :sizes "32x32"}]
                      [:link {:rel "apple-touch-icon" :href "/assets/icon.jpg"}]
                      [:link {:rel "alternate" :type "application/atom+xml" :title blog-name :href "/feed.xml"}]
                      (for [{:keys [title href]} feeds]
                        [:link {:rel "alternate" :type "application/atom+xml" :title title :href href}])
                      (for [[hreflang href] alternates]
                        [:link {:rel "alternate" :hreflang hreflang :href (str site-url href)}])
                      (when-not (or not-found? preview?)
                        [:link {:rel "canonical" :href (page-url path)}])
                      (when markdown?
                        [:link {:rel "alternate" :type "text/markdown" :href (markdown-path path)}])
                      (when-let [robots-content (or robots (when (or not-found? preview?) "noindex"))]
                        [:meta {:name "robots" :content robots-content}])
                      (when description
                        [:meta {:name "description" :content description}])
                      [:meta {:property "og:title" :content title}]
                      [:meta {:property "og:type" :content (or og-type (if (= path "/index.html") "website" "article"))}]
                      [:meta {:property "og:url" :content (page-url path)}]
                      (when-not (or not-found? preview?)
                        (list [:meta {:property "og:image" :content (str site-url (og-image-path path))}]
                              [:meta {:property "og:image:width" :content "1200"}]
                              [:meta {:property "og:image:height" :content "630"}]
                              [:meta {:property "og:image:alt" :content title}]))
                      [:meta {:property "og:site_name" :content blog-name}]
                      [:meta {:property "og:locale" :content (get og-locales (or lang "ja") "ja_JP")}]
                      (when (or (and post? datetime) article?)
                        (list (when datetime
                                [:meta {:property "article:published_time" :content (rfc3339 datetime)}])
                              (when-let [modified (or updated-datetime (when article? datetime))]
                                [:meta {:property "article:modified_time" :content (rfc3339 modified)}])
                              [:meta {:property "article:author" :content (str site-url (portfolio/urls :en))}]))
                      (when description
                        [:meta {:property "og:description" :content description}])
                      [:meta {:name "twitter:card" :content "summary_large_image"}]
                      [:meta {:name "twitter:site" :content "@conao_3"}]
                      [:meta {:name "twitter:creator" :content "@conao_3"}]
                      (when (adsense-eligible? page)
                        (list
                          [:meta {:name "google-adsense-account" :content *adsense-client*}]
                          [:script {:async true
                                    :src (str "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" *adsense-client*)
                                    :crossorigin "anonymous"}]))
                      (when-let [data (json-ld path page)]
                        [:script {:type "application/ld+json"}
                         (hiccup/raw (str/replace (json/write-str data :escape-slash false :escape-unicode false) "</" "<\\/"))])
                      [:style (hiccup/raw (or inline-css (inline-style)))]
                      [:script {:type "speculationrules"} (hiccup/raw speculation-rules)]
                      (when (str/includes? body "data-tex")
                        [:script {:src "/assets/math.js" :defer true}])
                      (when (and (content-entry? page) (str/includes? body "<pre"))
                        [:script {:src "/assets/code-copy.js" :defer true}])
                      (when (or (str/includes? body "lang-filter")
                                (str/includes? body "post-search-wrap"))
                        [:script {:src "/assets/post-list.js" :defer true}])
                      (when (str/includes? body "class=\"feed-copy\"")
                        [:script {:src "/assets/feed.js" :defer true}])
                      (when (str/includes? body "class=\"source-copy\"")
                        [:script {:src "/assets/source.js" :defer true}])
                      (when (str/includes? body "class=\"github-card\"")
                        [:script {:src "/assets/github-card.js" :defer true}])
                      (when (str/includes? body "class=\"youtube-card\"")
                        [:script {:src "/assets/youtube-card.js" :defer true}])
                      (when (str/includes? body "class=\"speakerdeck-card\"")
                        [:script {:src "/assets/speakerdeck-card.js" :defer true}])
                      (when (or (:canvas-map page) (str/includes? body "data-oss-map=\"true\""))
                        [:script {:src "/assets/oss-map.js" :defer true}])
                      (when (str/includes? body "data-contributions=\"true\"")
                        [:script {:src "/assets/contributions.js" :defer true}])]
                     [:body (when (:canvas-map page) {:class "has-canvas-map"})
                      [:a {:class "skip-link" :href "#main"}
                       (if (= lang "en") "Skip to content" "本文へスキップ")]
                      [:header
                       [:a {:class "site-title" :href "/"}
                        [:img {:src "/assets/icon.jpg" :alt "" :width 32 :height 32}]
                        blog-name]
                       [:nav
                        [:a {:href "/article/"} "Articles"]
                        [:a {:href "/tags/"} "Tags"]
                        [:a {:class "feed-link" :href "/feed/" :aria-label "Feed"}
                         (hiccup/raw feed-icon)
                         [:span {:class "feed-label"} "Feed"]]
                        [:a {:href sites/url} "Sites"]
                        (when portfolio-href
                          [:a {:href portfolio-href} "Portfolio"])
                        (when contributions-href
                          [:a {:href contributions-href} "OSS Contributions"])]]
                      (when draft?
                        [:p {:class "draft-banner"} "下書き: 開発用サーバーでだけ表示し、本番のビルドには出しません。"])
                      [:main {:id "main"} (hiccup/raw body)]
                      [:footer
                       [:a {:href "/"} blog-name]
                       [:span "© conao3"]
                       [:a {:href (if (= lang "en") (privacy/urls :en) (privacy/urls :ja))}
                        (if (= lang "en") "Privacy Policy" "プライバシーポリシー")]]])))


(def calendar-icon
  "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M4.75 0a.75.75 0 0 1 .75.75V2h5V.75a.75.75 0 0 1 1.5 0V2h1.25c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 13.25 16H2.75A1.75 1.75 0 0 1 1 14.25V3.75C1 2.784 1.784 2 2.75 2H4V.75A.75.75 0 0 1 4.75 0ZM2.5 7.5v6.75c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25V7.5Zm10.75-4H2.75a.25.25 0 0 0-.25.25V6h11V3.75a.25.25 0 0 0-.25-.25Z\"/></svg>")

(def pencil-icon
  "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M11.013 1.427a1.75 1.75 0 0 1 2.474 0l1.086 1.086a1.75 1.75 0 0 1 0 2.474l-8.61 8.61c-.21.21-.47.364-.756.445l-3.251.93a.75.75 0 0 1-.927-.928l.929-3.25c.081-.286.235-.547.445-.758l8.61-8.61Zm.176 4.823L9.75 4.81l-6.286 6.287a.253.253 0 0 0-.064.108l-.558 1.953 1.953-.558a.249.249 0 0 0 .108-.064Zm1.238-3.763a.25.25 0 0 0-.354 0L10.811 3.75l1.439 1.44 1.263-1.263a.25.25 0 0 0 0-.354Z\"/></svg>")

(def x-logo
  "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z\"/></svg>")


(defn x-share-url
  [title url]
  (let [encode #(str/replace (java.net.URLEncoder/encode % "UTF-8") "+" "%20")]
    (str "https://x.com/intent/post?text=" (encode title) "&url=" (encode url))))


(def github-mark
  "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656\"/></svg>")


(defn github-badge
  [href]
  [:a {:class "source-badge" :href href :aria-label "GitHub で原稿を開く"}
   (hiccup/raw github-mark)
   "GitHub"])


(defn source-group
  [{:keys [markdown-href org-href github-href]}]
  [:div {:class "source-group" :role "group" :aria-label "原稿"}
   [:a {:href (str "/preview" markdown-href)} ".md"]
   [:a {:href (str "/preview" org-href)} ".org"]
   [:a {:href github-href :aria-label "GitHub で原稿を開く"}
    (hiccup/raw github-mark)
    "GitHub"]])


(def lang-labels
  [["ja" "Japanese"] ["en" "English"]])


(defn lang-switch
  [lang translations]
  [:nav {:class "lang-switch" :aria-label "Language"}
   (for [[code label] lang-labels
         :when (contains? translations code)]
     (if (= code lang)
       [:span {:aria-current "page"} label]
       [:a {:href (page-href (translations code)) :hreflang code} label]))])


(def heading-pattern
  #"<h([23])\b([^>]*\bid=\"([^\"]+)\"[^>]*)>(.*?)</h\1>")


(defn strip-non-math-tags
  [s]
  (-> (or s "")
      (str/replace #"(?i)<span\s+class=\"math\"\s+data-tex=\"[^\"]*\"></span\s*>|<[^>]+>"
                   (fn [m] (if (str/starts-with? (str/lower-case m) "<span") m "")))
      str/trim))


(defn extract-headings
  [html]
  (->> (re-seq heading-pattern (or html ""))
       (keep (fn [[_ level _ id inner]]
               (when-not (= id "footnotes")
                 {:level (parse-long level)
                  :id id
                  :html-label (strip-non-math-tags inner)})))
       vec))


(defn add-heading-anchors
  [html en?]
  (let [label (if en? "Link to this section" "この見出しへのリンク")]
    (str/replace (or html "")
                 heading-pattern
                 (fn [[_ level attrs id inner]]
                   (str "<h" level attrs ">" inner
                        "<a class=\"heading-anchor\" href=\"#" id "\" aria-label=\"" label "\">#</a>"
                        "</h" level ">")))))


(defn post-ref-section
  [section-class heading page-lang items]
  (when (seq items)
    [:section {:class section-class :aria-label heading}
     [:h2 heading]
     [:ul
      (for [{:keys [path title date datetime updated updated-datetime draft?] src-lang :lang} items
            :let [src-lang (or src-lang "ja")]]
        [:li
         [:time {:datetime (or datetime updated-datetime)} (or date updated)]
         [:a (cond-> {:href (page-href path)}
               (not= src-lang page-lang)
               (assoc :hreflang src-lang :lang src-lang))
          title]
         (when draft? [:span {:class "draft-label"} (if (= page-lang "en") "Draft" "下書き")])])]]))


(defn- sponsor-id
  "Keep existing post campaigns stable. Articles have language-specific slugs."
  [path]
  (let [id (if (article-path? path)
             (str (if (str/starts-with? path "/article/en/") "article-en-" "article-ja-")
                  (second (re-matches article-path-pattern path)))
             (second (re-matches #"/blog/\d{4}/([a-z0-9]+)\.html" path)))]
    (when-not (and id (<= (count (str "notes-" id)) 100))
      (throw (ex-info "Invalid sponsor campaign" {:path path})))
    id))


(defn- sponsor-path
  [id]
  (str "/support/github/" id))


(defn- sponsor-redirects
  [entries]
  (reduce (fn [redirects [path _]]
            (let [id (sponsor-id path)
                  from (sponsor-path id)]
              (when (contains? redirects from)
                (throw (ex-info "Duplicate sponsor campaign" {:path path :from from})))
              (assoc redirects from (str "https://github.com/sponsors/conao3?metadata_campaign=notes-" id))))
          (sorted-map) entries))


(defn- sponsor-card
  [path en?]
  [:div {:class "oss-support"}
   [:a {:class "sponsor-card" :href (sponsor-path (sponsor-id path))
        :target "_blank" :rel "noopener noreferrer nofollow"}
    [:img {:src "/assets/icon.jpg" :alt "" :width 52 :height 52 :loading "lazy"}]
    [:span {:class "sponsor-bio"}
     [:strong "conao3"]
     [:span (if en?
              "I develop open source tools for Emacs, Clojure, and Lean."
              "Emacs、Clojure、Lean などの OSS を開発しています。")]]
    [:span {:class "sponsor-action"}
     [:svg {:aria-hidden "true" :width 18 :height 18 :viewBox "0 0 24 24"}
      [:path {:d "M12 20.5 3.9 12.6C-2 6.7 6.3-1.1 12 5.2c5.7-6.3 14 1.5 8.1 7.4Z"
              :stroke "currentColor" :stroke-linejoin "round" :stroke-width 1.9 :fill "none"}]]
     (if en? "Sponsor on GitHub" "GitHub Sponsors で支援する")
     [:svg {:aria-hidden "true" :width 15 :height 15 :viewBox "0 0 24 24"}
      [:path {:d "M6 18 18 6M6 6h12v12" :stroke "currentColor" :stroke-width 2
              :fill "none" :stroke-linecap "round" :stroke-linejoin "round"}]]]]])


(defn ad-slot
  [en? client slot]
  [:aside {:class "ad-slot" :aria-label (if en? "Advertisements" "広告")}
   [:span {:class "ad-slot-label" :aria-hidden "true"} (if en? "Advertisements" "広告")]
   [:ins {:class "adsbygoogle"
          :style "display:block"
          :data-ad-client client
          :data-ad-slot slot
          :data-ad-format "auto"
          :data-full-width-responsive "true"}]
   [:script (hiccup/raw "(adsbygoogle = window.adsbygoogle || []).push({});")]])


(defn render-content
  [{:keys [title body date datetime updated updated-datetime url post? article? tags tag-counts sources lang translations backlinks related-posts prev-post next-post canvas-map draft?] :as page}]
  (let [page-lang (or lang "ja")
        en? (= page-lang "en")
        entry? (content-entry? page)
        headings (when entry? (extract-headings body))
        show-toc? (and entry? (>= (count (filter #(= 2 (:level %)) headings)) 3))
        rendered-body (if entry? (add-heading-anchors body en?) body)
        pub-label (if en? "Published" "公開")
        upd-label (if en? "Updated" "更新")
        split? (and article? canvas-map)]
    (hiccup/html
      [:article (when split? {:class "canvas-article"})
       [:header
        (when (seq translations) (lang-switch page-lang translations))
        [:h1 title]
        (when entry?
          [:div {:class "post-meta"}
           [:div {:class "post-meta-main"}
            (if article?
              [:span {:class "post-dates"}
               [:span {:class "post-date" :title upd-label}
                (hiccup/raw pencil-icon) [:span {:class "visually-hidden"} upd-label]
                [:time {:datetime (or updated-datetime datetime)} (or updated date)]]]
              [:span {:class "post-dates"}
               [:span {:class "post-date" :title pub-label}
                (hiccup/raw calendar-icon) [:span {:class "visually-hidden"} pub-label] [:time {:datetime datetime} date]]
               (when (and updated (not= updated date))
                 [:span {:class "post-date" :title upd-label}
                  (hiccup/raw pencil-icon) [:span {:class "visually-hidden"} upd-label] [:time {:datetime updated-datetime} updated]])])
            [:a {:class "share-x" :href (x-share-url title url) :target "_blank" :rel "noopener"}
             (hiccup/raw x-logo)
             (if en? "Post" "ポスト")]]
           (when sources (source-group sources))])
        (when (and post? (seq tags))
          [:ul {:class "post-tags"}
           (for [tag (sort-by #(- (get tag-counts % 0)) tags)
                 :let [n (get tag-counts tag)]]
             [:li [:a (cond-> {:href (page-href (tag-path tag))}
                        (= 1 n) (assoc :class "tag-single"))
                   (str "#" tag)
                   (when n [:span {:class "tag-count"} n])]])])]
       (let [prose (list
                     (when show-toc?
                       (let [toc-label (if en? "Table of contents" "目次")]
                         [:nav {:class "toc" :aria-label toc-label}
                          [:details
                           [:summary toc-label]
                           [:ol
                            (for [{:keys [level id html-label]} headings]
                              [:li (when (= level 3) {:class "toc-sub"})
                               [:a {:href (str "#" id)} (hiccup/raw html-label)]])]]]))
                     [:div {:class "content"} (hiccup/raw rendered-body)]
                     (when entry? (sponsor-card (:path page) en?))
                     (when (and *adsense-client* *adsense-post-slot* (not draft?))
                       (ad-slot en? *adsense-client* *adsense-post-slot*))
                     (post-ref-section "backlinks" (if en? "Referenced by" "この記事へのリンク") page-lang backlinks))]
         (if split?
           [:div {:class "canvas-article-split"}
            [:aside {:class "canvas-article-pane" :aria-label (if en? "Interactive map" "全体地図")}
             (hiccup/raw canvas-map)]
            [:div {:class "canvas-article-resizer" :role "separator" :aria-orientation "vertical"
                   :aria-label (if en? "Resize map and text panes" "地図と本文の幅を調整") :tabindex 0}]
            [:div {:class "canvas-article-prose"} prose]]
           prose))
       (when post?
         (post-ref-section "related-posts" (if en? "Related posts" "関連記事") page-lang related-posts))
       (when (and post? (or prev-post next-post))
         [:nav {:class "post-nav" :aria-label (if en? "Post navigation" "前後の記事")}
          (if prev-post
            [:a {:class "post-nav-link post-nav-prev" :href (page-href (:path prev-post))}
             [:span {:class "post-nav-label"} (if en? "← Previous" "← 前の記事")]
             [:span {:class "post-nav-title"} (:title prev-post)]]
            [:span {:class "post-nav-spacer" :aria-hidden "true"}])
          (when next-post
            [:a {:class "post-nav-link post-nav-next" :href (page-href (:path next-post))}
             [:span {:class "post-nav-label"} (if en? "Next →" "次の記事 →")]
             [:span {:class "post-nav-title"} (:title next-post)]])])])))


(defn source-preview-page
  [source-path {:keys [title lang draft? sources article?]} text]
  (let [file-name (last (str/split source-path #"/"))
        article-path (str/replace source-path #"\.(md|org)$" "")
        en? (= lang "en")]
    {:title file-name
     :description (if en?
                    (str "Source " file-name " for \"" title "\".")
                    (str "「" title "」の " file-name " の中身。"))
     :lang lang
     :draft? draft?
     :preview? true
     :body (hiccup/html
             [:article
              [:header
               [:h1 file-name]
               [:div {:class "post-meta"}
                [:div {:class "post-meta-main"}
                 [:a {:class "source-badge" :href article-path} (if en? (if article? "Back to article" "Back to post") "記事に戻る")]
                 [:a {:class "source-badge" :href source-path} (if en? "Open raw" "そのまま開く")]
                 (github-badge (:github-href sources))]]]
              [:div {:class "content"}
               (if en?
                 [:p "This is " file-name " for " [:a {:href article-path} title] ". "
                  "\"Open raw\" returns the raw file directly."]
                 [:p "「" [:a {:href article-path} title] "」の " file-name " です。"
                  "「そのまま開く」はファイルをそのまま返します。"])
               [:div {:class "feed-copy"}
                [:input {:type "text" :readonly true :value (str "curl " site-url source-path) :aria-label (if en? "Command to fetch file" "取得するコマンド")}]
                [:button {:type "button" :hidden true} (if en? "Copy" "コピー")]]
               [:div {:class "source-copy"}
                [:button {:type "button" :hidden true} (if en? "Copy all" "全文をコピー")]]
               [:pre {:class "source-text"} [:code text]]]])}))


(defn listed-posts
  [posts]
  (let [paths (set (map first posts))]
    (remove (fn [[_ page]] (contains? paths (:original page))) posts)))


(def lang-filters
  [["" "All"] ["ja" "Japanese"] ["en" "English"]])


(defn lang-filter-group
  []
  [:div {:class "lang-switch lang-filter" :role "group" :aria-label "Language" :hidden true}
   (for [[code label] lang-filters]
     [:button {:type "button" :data-filter code :aria-pressed (str (= code ""))} label])])


(def search-icon
  "<svg viewBox=\"0 0 20 20\" width=\"16\" height=\"16\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m18.53027,17.46973l-5.08325-5.08325c.96936-1.20142,1.55298-2.72644,1.55298-4.38647,0-3.85938-3.14062-7-7-7S1,4.14062,1,8s3.14062,7,7,7c1.66003,0,3.18506-.58362,4.38647-1.55298l5.08325,5.08325c.14648.14648.33789.21973.53027.21973s.38379-.07324.53027-.21973c.29297-.29297.29297-.76758,0-1.06055Zm-10.53027-3.96973c-3.03223,0-5.5-2.46777-5.5-5.5s2.46777-5.5,5.5-5.5,5.5,2.46777,5.5,5.5-2.46777,5.5-5.5,5.5Z\" fill=\"currentColor\"/></svg>")


(defn post-list-items
  ([posts]
   (post-list-items posts nil))
  ([posts {:keys [feed-href feed-tag searchable?]}]
   (let [rows (->> (listed-posts posts)
                   (sort-by (fn [[k v]] [(:datetime v) k]))
                   reverse
                   (map (fn [[k v]]
                          (let [lang (or (:lang v) "ja")
                                translations (or (:translations v) {lang k})
                                versions (or (:versions v) {lang (select-keys v [:title :date :datetime :description])})
                                codes (cons lang (sort (keys (dissoc translations lang))))
                                search-text (when searchable?
                                              (str/lower-case
                                                (str/join " "
                                                          (concat
                                                            (mapcat (fn [code]
                                                                      (let [{:keys [title date description]} (versions code)]
                                                                        [title date description]))
                                                                    codes)
                                                            (:tags v)))))]
                            {:langs (set codes)
                             :html [:li (cond-> {:data-langs (str/join " " codes)}
                                          search-text (assoc :data-search search-text))
                                    (for [code codes
                                          :let [{:keys [title date datetime]} (versions code)]]
                                      [:span {:class "post-version" :data-lang code}
                                       [:time {:datetime datetime} date]
                                       [:a {:href (page-href (translations code)) :hreflang code} title]])
                                    (when (:draft? v) [:span {:class "draft-label"} "下書き"])]}))))
         has-filter (< 1 (count (reduce into #{} (map :langs rows))))
         feed-link (when feed-href
                     [:a (cond-> {:class "source-badge tag-feed-link" :href feed-href}
                           feed-tag (assoc :data-feed-tag feed-tag))
                      (hiccup/raw feed-icon)
                      "Feed"])]
     (list
       (when (or feed-link has-filter searchable?)
         [:div {:class "post-list-bar"}
          feed-link
          (when searchable?
            (list
              [:label {:class "visually-hidden" :for "post-search"} "タイトルやタグで記事を検索"]
              [:div {:class "post-search-wrap" :hidden true}
               (hiccup/raw search-icon)
               [:input {:id "post-search" :type "search" :placeholder "タイトルやタグで記事を検索"}]
               [:kbd {:class "search-kbd" :aria-hidden "true"} "/"]]))
          (when has-filter
            (lang-filter-group))])
       (when searchable?
         (list
           [:p {:class "post-result-count" :aria-live "polite" :aria-atomic "true" :hidden true}]
           [:div {:class "post-empty" :hidden true}
            [:p "一致する記事がありません。"]
            [:button {:type "button"} "クリア"]]))
       [:ul (map :html rows)]))))


(defn article-sort-key
  [[path page]]
  [(or (:updated-datetime page) (:datetime page)) path])


(defn article-list-items
  [articles {:keys [filter?]}]
  (let [rows (->> (listed-posts articles)
                  (sort-by article-sort-key)
                  reverse
                  (map (fn [[k v]]
                         (let [lang (or (:lang v) "ja")
                               translations (or (:translations v) {lang k})
                               versions (or (:versions v) {lang v})
                               codes (cons lang (sort (keys (dissoc translations lang))))]
                           {:langs (set codes)
                            :html [:li {:data-langs (str/join " " codes)}
                                   (for [code codes
                                         :let [{:keys [title date datetime updated updated-datetime description draft?]} (versions code)]]
                                     [:div {:class "post-version" :data-lang code}
                                      [:time {:datetime (or updated-datetime datetime)} (or updated date)]
                                      [:a {:href (page-href (translations code)) :hreflang code} title]
                                      (when draft? [:span {:class "draft-label"} (if (= code "en") "Draft" "下書き")])
                                      (when description [:p {:class "article-description"} description])])]}))))
        has-filter (and filter? (< 1 (count (reduce into #{} (map :langs rows)))))]
    (list
      (when has-filter
        [:div {:class "post-list-bar"} (lang-filter-group)])
      [:ul (map :html rows)])))


(defn article-index-page
  [articles]
  {:title "Articles"
   :description "Conao3 Notes で更新しながら育てていく記事の一覧。"
   :date (some->> (listed-posts articles) (sort-by article-sort-key) last second article-date)
   :body (hiccup/html
           [:article
            [:header [:h1 "Articles"]]
            (if (seq articles)
              [:section {:class "post-list article-list"}
               (article-list-items articles {:filter? true})]
              [:div {:class "content"}
               [:p "まだ記事はありません。"]])])})


(defn posts-by-tag
  [posts]
  (->> posts
       (mapcat (fn [[path page]] (map (fn [tag] [tag [path page]]) (:tags page))))
       (group-by first)
       (#(update-vals % (partial map second)))))


(defn tag-feed-entries
  [tag tagged]
  (let [ja-posts (filter (fn [[_ page]] (= (or (:lang page) "ja") "ja")) tagged)
        en-posts (filter (fn [[_ page]] (= (:lang page) "en")) tagged)
        tag-url (page-url (tag-path tag))]
    (cond-> [{:lang-key :all
              :path (tag-feed-path tag)
              :title (str "#" tag " - " blog-name)
              :subtitle (str "Conao3 Notes のタグ「#" tag "」の記事フィード。")
              :alternate-url tag-url
              :lang "ja"
              :posts tagged}]
      (seq ja-posts)
      (conj {:lang-key :ja
             :path (tag-feed-path tag "ja")
             :title (str "#" tag " (日本語) - " blog-name)
             :subtitle (str "Conao3 Notes のタグ「#" tag "」の日本語記事フィード。")
             :alternate-url (str tag-url "?lang=ja")
             :lang "ja"
             :posts ja-posts})
      (seq en-posts)
      (conj {:lang-key :en
             :path (tag-feed-path tag "en")
             :title (str "#" tag " (English) - " blog-name)
             :subtitle (str "English posts tagged #" tag " on " blog-name ".")
             :alternate-url (str tag-url "?lang=en")
             :lang "en"
             :posts en-posts}))))


(defn tag-feeds
  [posts]
  (into {}
        (for [[tag tagged] (posts-by-tag posts)
              {:keys [path title subtitle alternate-url lang posts]} (tag-feed-entries tag tagged)]
          [path (atom-feed posts {:title title
                                  :subtitle subtitle
                                  :id (str site-url path)
                                  :alternate-url alternate-url
                                  :self-url (str site-url path)
                                  :lang lang})])))


(defn tag-pages
  [posts]
  (let [by-tag (posts-by-tag posts)
        latest-date #(->> % (keep (comp :date second)) sort last)]
    (when (seq by-tag)
      (into {"/tags/index.html"
             {:title "タグ"
              :description "Conao3 Notes の記事に付けたタグの一覧。"
              :date (latest-date posts)
              :body (hiccup/html
                      [:article
                       [:header [:h1 "タグ"]]
                       [:section {:class "tag-index"}
                        [:div {:class "post-list-bar"}
                         [:label {:class "visually-hidden" :for "tag-search"} "タグを検索"]
                         [:div {:class "post-search-wrap" :hidden true}
                          (hiccup/raw search-icon)
                          [:input {:id "tag-search" :type "search" :placeholder "タグを検索"}]
                          [:kbd {:class "search-kbd" :aria-hidden "true"} "/"]]]
                        [:p {:class "post-result-count" :aria-live "polite" :aria-atomic "true" :hidden true}]
                        [:div {:class "post-empty" :hidden true}
                         [:p "一致するタグがありません。"]
                         [:button {:type "button"} "クリア"]]
                        [:ul {:class "tag-list"}
                         (for [[tag tagged] (sort-by (fn [[tag tagged]] [(- (count (listed-posts tagged))) tag]) by-tag)
                               :let [n (count (listed-posts tagged))]]
                           [:li {:data-search (str/lower-case tag)}
                            [:a (cond-> {:href (page-href (tag-path tag))} (= 1 n) (assoc :class "tag-single"))
                             (str "#" tag) [:span {:class "tag-count"} n]]])]]])}}
            (map (fn [[tag tagged]]
                   (let [feeds (tag-feed-entries tag tagged)
                         single? (= 1 (count (listed-posts tagged)))]
                     [(tag-path tag)
                      (cond-> {:title (str "#" tag)
                               :description (str "タグ「" tag "」を付けた記事の一覧。")
                               :date (latest-date tagged)
                               :feeds (mapv (fn [{:keys [title path]}] {:title title :href path}) feeds)
                               :body (hiccup/html
                                       [:article
                                        [:header [:h1 (str "#" tag)]]
                                        [:section {:class "post-list"}
                                         (post-list-items tagged {:feed-href (str "/feed/?tag=" tag)
                                                                  :feed-tag tag})]
                                        [:p [:a {:href "/tags/"} "All tags"]]])}
                        single? (assoc :robots "noindex, follow"))])))
            by-tag))))


(defn feed-page
  [feed-xml posts date]
  (let [feed-url (str site-url "/feed.xml")
        lines (str/split-lines feed-xml)
        rest-count (dec (count (filter #(= "  <entry>" %) lines)))
        head (let [n (count (take-while #(not= "  </entry>" %) lines))]
               (str/join "\n" (concat (take (inc n) lines) [(str "  <!-- 残りの " rest-count " 件の entry -->") "</feed>"])))
        by-tag (posts-by-tag posts)
        tag-options (for [[tag tagged] (sort-by (fn [[tag tagged]] [(- (count (listed-posts tagged))) tag]) by-tag)
                          :let [langs (->> tagged (map (fn [[_ p]] (or (:lang p) "ja"))) set sort)
                                n (count (listed-posts tagged))]]
                      {:tag tag :count n :langs langs})]
    {:title "フィード"
     :description "Conao3 Notes の新着記事を配る Atom フィードの URL と中身。"
     :date date
     :body (hiccup/html
             [:article
              [:header [:h1 "フィード"]]
              [:div {:class "content"}
               [:p "新着記事を Atom フィード (XML) で配っています。対象と言語を選ぶと、フィードリーダーに登録する URL を取得できます。"]
               [:div {:class "feed-controls" :hidden true :data-site-url site-url}
                [:label {:class "visually-hidden" :for "feed-tag"} "対象"]
                [:div {:class "feed-select-wrap"}
                 [:select {:id "feed-tag"}
                  [:option {:value "" :data-langs "en ja"} "すべての記事"]
                  (for [{:keys [tag count langs]} tag-options]
                    [:option {:value tag :data-langs (str/join " " langs)} (str "#" tag " (" count ")")])]
                 [:svg {:viewBox "0 0 10 10" :width 10 :height 10 :aria-hidden "true" :focusable "false"}
                  [:path {:d "m7.96531,5.17798c.01245-.05957.03369-.11743.03369-.17798s-.02124-.11841-.03369-.17798c-.0105-.05029-.0105-.10205-.03003-.15015-.02344-.05811-.06812-.10669-.10449-.15942-.02905-.04224-.04639-.08997-.08374-.12769-.00122-.00122-.00293-.00146-.00415-.00269s-.00146-.00293-.00269-.00415L3.61521.30273c-.34375-.33984-.89746-.33691-1.2373.00684s-.33691.89844.00684,1.2373l3.49536,3.45312-3.49536,3.45312c-.34375.33887-.34668.89355-.00684,1.2373.1709.17285.39648.25977.62207.25977.22168,0,.44434-.08398.61523-.25293l4.125-4.0752c.00122-.00122.00146-.00293.00269-.00415s.00293-.00146.00415-.00269c.03735-.03772.05469-.08545.08374-.12769.03638-.05273.08105-.10132.10449-.15942.01953-.0481.01953-.09985.03003-.15015Z" :fill "currentColor"}]]]
                [:div {:class "feed-lang" :role "group" :aria-label "Language"}
                 (for [[code label] lang-filters]
                   [:button {:type "button" :data-lang code :aria-pressed (str (= code ""))} label])]]
               [:div {:class "feed-copy"}
                [:input {:type "text" :readonly true :value feed-url :aria-label "フィードの URL"}]
                [:button {:type "button" :hidden true} "コピー"]]
               [:p [:a {:class "feed-open" :href "/feed.xml"} "feed.xml を開く"]]
               [:h2 "サイト全体のフィード"]
               [:ul
                [:li [:a {:href "/feed.xml"} "feed.xml"] " (すべての記事)"]
                [:li [:a {:href "/feed.ja.xml"} "feed.ja.xml"] " (日本語のみ)"]
                [:li [:a {:href "/feed.en.xml"} "feed.en.xml"] " (英語のみ)"]]
               [:h2 "feed.xml の冒頭"]
               [:p "新しい順に記事のタイトル、URL、日時、要約が入っています。最初の 1 件までを抜き出すと次のとおりです。"]
               (hiccup/raw (highlight "xml" head))]])}))


(defn check-originals
  [pages]
  (doseq [[path {:keys [original lang title article?]}] pages
          :when original]
    (let [target (get pages original)]
      (when-not target
        (throw (ex-info (str "Original not found: " original) {:path path :title title})))
      (when (not= (boolean article?) (boolean (:article? target)))
        (throw (ex-info (str "Original must be the same kind of page (blog post or article): " path " -> " original)
                        {:path path :title title})))
      (when (= (or lang "ja") (or (:lang target) "ja"))
        (throw (ex-info (str "Original has the same language: " original) {:path path :title title})))))
  pages)


(defn translation-alternates
  [{:keys [original path translations]}]
  (concat (map (fn [[code p]] [code (page-href p)]) (sort translations))
          [["x-default" (page-href (or original path))]]))


(defn link-translations
  [pages]
  (let [groups (->> pages
                    (keep (fn [[path {:keys [original lang]}]]
                            (when-let [target (get pages original)]
                              {original {(or (:lang target) "ja") original
                                         (or lang "ja") path}})))
                    (apply merge-with merge))]
    (update-vals pages
                 (fn [page]
                   (if-let [translations (get groups (or (:original page) (:path page)))]
                     (assoc page
                            :translations translations
                            :versions (into {}
                                            (map (fn [[code p]] [code (select-keys (get pages p) [:title :date :datetime :updated :updated-datetime :description :draft?])]))
                                            translations))
                     page)))))


(defn normalize-internal-target
  [href]
  (when href
    (let [path (-> href
                   (str/replace #"^https?://s\.conao3\.com" "")
                   (str/replace #"[#?].*$" ""))]
      (or (when-let [[_ base] (re-matches #"^(/blog/\d{4}/[a-z0-9]+)(?:/|\.html)?$" path)]
            (str base ".html"))
          (when-let [[_ base slug] (re-matches #"^(/article/(?:en/)?([a-z0-9][a-z0-9-]*))(?:/|\.html)?$" path)]
            (when-not (= slug "index")
              (str base ".html")))))))


(defn internal-content-targets
  [html]
  (->> (re-seq #"<a\b[^>]*\bhref=(?:\"([^\"]+)\"|'([^']+)')" (or html ""))
       (keep (fn [[_ dq sq]] (normalize-internal-target (or dq sq))))
       distinct))


(defn link-backlinks
  [pages]
  (let [incoming (->> pages
                      (filter (fn [[_ page]] (and (content-entry? page) (:markdown? page))))
                      (mapcat (fn [[src-path src]]
                                (for [target (internal-content-targets (str (:canvas-map src) (:body src)))
                                      :when (and (not= target src-path)
                                                 (content-entry? (get pages target)))]
                                  [target src])))
                      (group-by first)
                      (#(update-vals % (partial map second))))]
    (update-vals pages
                 (fn [page]
                   (if-let [sources (seq (get incoming (:path page)))]
                     (let [target-lang (or (:lang page) "ja")
                           chosen (->> sources
                                       (group-by #(or (:original %) (:path %)))
                                       vals
                                       (map (fn [group]
                                              (or (first (filter #(= (or (:lang %) "ja") target-lang) group))
                                                  (first (filter #(nil? (:original %)) group))
                                                  (first group))))
                                       (sort-by (fn [src] [(or (:datetime src) (:updated-datetime src)) (:path src)]))
                                       reverse
                                       (mapv #(select-keys % [:path :title :date :datetime :updated :updated-datetime :lang :draft?])))]
                       (assoc page :backlinks chosen))
                     page)))))


(defn check-internal-links
  [drafts? pages]
  (doseq [[src-path src] pages
          :when (and (content-entry? src) (:markdown? src))
          target (internal-content-targets (str (:canvas-map src) (:body src)))]
    (let [dest (get pages target)]
      (when-not (and dest (content-entry? dest))
        (throw (ex-info (str "Broken internal link: " src-path " -> " target)
                        {:source src-path :target target})))
      (when (and (not drafts?) (not (:draft? src)) (:draft? dest))
        (throw (ex-info (str "Published post links to draft: " src-path " -> " target)
                        {:source src-path :target target})))))
  pages)


(defn link-related-posts
  [pages]
  (let [posts (->> pages
                   (filter (fn [[_ page]] (and (:post? page) (:markdown? page))))
                   (map second))
        posts-by-lang (group-by #(or (:lang %) "ja") posts)
        tag-idf-by-lang (update-vals posts-by-lang
                                     (fn [lang-posts]
                                       (let [total (double (count lang-posts))
                                             df (frequencies (mapcat (comp distinct :tags) lang-posts))]
                                         (update-vals df (fn [n]
                                                           (+ 0.5 (Math/log (/ (+ total 1.0) (+ (double n) 1.0)))))))))
        group-of (fn [p] (or (:original p) (:path p)))]
    (update-vals pages
                 (fn [page]
                   (if (and (:post? page) (:markdown? page) (seq (:tags page)))
                     (let [page-lang (or (:lang page) "ja")
                           page-tags (set (:tags page))
                           tag-idf (get tag-idf-by-lang page-lang {})
                           self-group (group-of page)
                           excluded-groups (into #{self-group}
                                                 (concat
                                                   (map (fn [b]
                                                          (let [bp (get pages (:path b))]
                                                            (group-of bp)))
                                                        (:backlinks page))
                                                   (keep (fn [target]
                                                           (when-let [tp (get pages target)]
                                                             (group-of tp)))
                                                         (internal-content-targets (str (:canvas-map page) (:body page))))))
                           related (->> (get posts-by-lang page-lang)
                                        (keep (fn [cand]
                                                (let [cand-group (group-of cand)]
                                                  (when-not (contains? excluded-groups cand-group)
                                                    (let [shared (set/intersection page-tags (set (:tags cand)))]
                                                      (when (seq shared)
                                                        (let [score (reduce (fn [acc t] (+ acc (get tag-idf t 0.5))) 0.0 shared)]
                                                          [(Math/round (* score 10000.0)) cand])))))))
                                        (sort-by (fn [[score cand]] [score (:datetime cand) (:path cand)]))
                                        reverse
                                        (take 5)
                                        (mapv (fn [[_ cand]]
                                                (select-keys cand [:path :title :date :datetime :lang :draft?]))))]
                       (cond-> page (seq related) (assoc :related-posts related)))
                     page)))))


(defn link-tag-counts
  [pages]
  (let [counts (-> (filter (fn [[_ page]] (:post? page)) pages)
                   posts-by-tag
                   (update-vals (comp count listed-posts)))]
    (update-vals pages
                 (fn [page]
                   (cond-> page
                     (and (:post? page) (seq (:tags page))) (assoc :tag-counts (select-keys counts (:tags page))))))))


(defn link-prev-next
  [pages]
  (let [by-lang (->> pages
                     (filter (fn [[_ page]] (and (:post? page) (:markdown? page))))
                     (group-by (fn [[_ page]] (or (:lang page) "ja"))))
        neighbors (reduce
                    (fn [acc [_ lang-posts]]
                      (let [ordered (vec (sort-by (fn [[k v]] [(:datetime v) k]) lang-posts))
                            n (count ordered)]
                        (reduce
                          (fn [m i]
                            (let [[path _] (nth ordered i)
                                  prev-entry (when (pos? i)
                                               (select-keys (second (nth ordered (dec i))) [:path :title :date :datetime :draft?]))
                                  next-entry (when (< (inc i) n)
                                               (select-keys (second (nth ordered (inc i))) [:path :title :date :datetime :draft?]))]
                              (assoc m path (cond-> {}
                                              prev-entry (assoc :prev-post prev-entry)
                                              next-entry (assoc :next-post next-entry)))))
                          acc
                          (range n))))
                    {}
                    by-lang)]
    (update-vals pages
                 (fn [page]
                   (if-let [adj (get neighbors (:path page))]
                     (merge page adj)
                     page)))))


(def ^:private file-cache (atom {}))
(def ^:private parsed-markdown-cache (atom {}))


(defn- file-sig
  [path]
  (let [f (io/file path)]
    (when (.isFile f)
      [(.getPath f) (.lastModified f) (.length f)])))


(defn- dir-sig
  [dir re]
  (let [root (io/file dir)]
    (when (.isDirectory root)
      (->> (file-seq root)
           (filter (fn [^java.io.File f] (and (.isFile f) (re-find re (.getName f)))))
           (map (fn [^java.io.File f] [(.getPath f) (.lastModified f) (.length f)]))
           (sort-by first)
           vec))))


(defn- git-head-sig
  []
  (let [head-file (io/file ".git/HEAD")]
    (when (.isFile head-file)
      (let [head (str/trim (slurp head-file))
            ref-path (when (str/starts-with? head "ref: ")
                       (str ".git/" (subs head 5)))]
        [head
         (when ref-path (file-sig ref-path))
         (file-sig ".git/packed-refs")]))))


(defn- cached-by-sig
  [k sig f]
  (let [entry (get @file-cache k)]
    (if (and entry (= sig (:sig entry)))
      (:val entry)
      (let [v (f)]
        (swap! file-cache assoc k {:sig sig :val v})
        v))))


(defn- cached-contributions-data
  []
  (cached-by-sig
    :contributions
    [(file-sig "resources/contributions/data.json")
     (file-sig "resources/contributions/config.json")]
    contributions/load-data))


(defn- cached-org-subtrees
  []
  (cached-by-sig
    :org-subtrees
    (mapv file-sig org-source-files)
    org-subtrees))


(defn- cached-git-revision
  []
  (cached-by-sig :git-revision (git-head-sig) git-revision))


(defn- cached-inline-style
  []
  (cached-by-sig :inline-style (mapv file-sig stylesheets) inline-style))


(defn- markdown-img-sig
  [v]
  (->> (re-seq #"(?:(?:\.\./)+resources/public)?(/img/[^\"')\s#?]+)" v)
       (map second)
       distinct
       sort
       (mapv (fn [img] (file-sig (str "resources/public" img))))))


(defn- parse-markdown-cached
  [k v]
  (let [sig [v (markdown-img-sig v)]
        entry (get @parsed-markdown-cache k)]
    (if (and entry (= sig (:sig entry)))
      (:val entry)
      (let [parsed (parse-markdown v)]
        (swap! parsed-markdown-cache assoc k {:sig sig :val parsed})
        parsed))))


(defn- build-site
  [{:keys [drafts? include-public?] :or {include-public? true}}]
  (let [contribution-data (cached-contributions-data)
        portfolio-langs (->> (keys portfolio/paths)
                             (filter #(or drafts? (not (get-in portfolio/pages [% :draft?]))))
                             set)
        orgs (cached-org-subtrees)
        revision (cached-git-revision)
        css (delay (cached-inline-style))
        contents (->> (stasis/slurp-directory "generated/contents" #"\.md$")
                      (map (fn [[k v]]
                             (let [p (parse-markdown-cached k v)
                                   path (str (subs k 0 (- (count k) 3)) ".html")
                                   article? (article-path? path)
                                   _ (when article? (validate-article-path path))
                                   _ (when-not (= path "/index.html") (validate-entry-metadata path (:metadata p)))
                                   obj {:title (:title (:metadata p))
                                        :path path
                                        :url (page-url path)
                                        :post? (and (not= path "/index.html") (not article?))
                                        :article? article?
                                        :date (some-> (:date (:metadata p)) (subs 0 10))
                                        :datetime (some-> (:date (:metadata p)) (str/replace " " "T"))
                                        :updated (some-> (:updated (:metadata p)) (subs 0 10))
                                        :updated-datetime (some-> (:updated (:metadata p)) (str/replace " " "T"))
                                        :lang (:lang (:metadata p))
                                        :original (some-> (:original (:metadata p)) str/trim not-empty (str ".html"))
                                        :tags (parse-tags (:tags (:metadata p)))
                                        :draft? (= "true" (some-> (:draft (:metadata p)) str/lower-case))
                                        :description (:description p)
                                        :markdown? true
                                        :source (second (str/split v #"\n\n" 2))
                                        :sources (when-let [{:keys [file lines]} (get orgs path)]
                                                   {:markdown-href (markdown-path path)
                                                    :org-href (org-path path)
                                                    :github-href (source-github-url revision file lines)})
                                        :raw-html (:html p)
                                        :body (:html p)}
                                   obj (if article?
                                         (let [{:keys [canvas-map body]} (oss-map/extract-primary-canvas-map (:html p) (:lang (:metadata p)))]
                                           (cond-> (assoc obj :body body)
                                             canvas-map (assoc :canvas-map canvas-map)))
                                         (assoc obj :body (oss-map/expand-canvas-maps (:html p) (:lang (:metadata p)))))]
                               [path obj])))
                      (into {})
                      (merge (into {}
                                   (map (fn [[lang path]]
                                          [path {:title (get-in portfolio/pages [lang :title])
                                                 :description (get-in portfolio/pages [lang :description])
                                                 :lang (name lang)
                                                 :og-type "profile"
                                                 :draft? (get-in portfolio/pages [lang :draft?])
                                                 :portfolio? true
                                                 :body (portfolio/body lang portfolio-langs contribution-data)}]))
                                   (select-keys portfolio/paths portfolio-langs))
                              (into {}
                                    (map (fn [[lang path]]
                                           [path (assoc (privacy/pages lang)
                                                        :privacy? true
                                                        :body (privacy/body lang))]))
                                    privacy/paths))
                      check-originals
                      (check-internal-links drafts?)
                      (remove (fn [[_ page]] (and (:draft? page) (not drafts?))))
                      (into {})
                      link-translations
                      link-backlinks
                      link-related-posts
                      link-tag-counts
                      link-prev-next
                      (#(update-vals % (fn [page] (cond-> page (:markdown? page) (assoc :body (render-content page)))))))
        portfolio-href (fn [lang]
                         (let [lang (if (= lang "en") :en :ja)]
                           (when (contains? contents (portfolio/paths lang))
                             (portfolio/urls lang))))
        contributions-href (fn [lang]
                             (contributions/urls (if (= lang "en") :en :ja)))
        blog-inx (hiccup/html
                   [:section {:class "post-list"}
                    [:h2 "Blogs"]
                    (post-list-items (filter (comp :post? second) contents)
                                     {:searchable? true})])
        posts (->> contents
                   (filter (comp :post? second))
                   (sort-by (fn [[k v]] [(:datetime v) k]))
                   reverse)
        articles (->> contents
                      (filter (comp :article? second))
                      (sort-by article-sort-key)
                      reverse)
        entries (concat posts articles)
        article-inx (when (seq articles)
                      (hiccup/html
                        [:section {:class "post-list article-list"}
                         [:h2 "Articles"]
                         (article-list-items articles {:filter? false})]))
        contents (-> contents
                     (update-in ["/index.html" :body] #(str % article-inx blog-inx))
                     (assoc "/article/index.html" (article-index-page articles))
                     (merge (tag-pages posts))
                     (assoc "/404.html" {:title "ページが見つかりません"
                                         :not-found? true
                                         :body (hiccup/html
                                                 [:article
                                                  [:header [:h1 "ページが見つかりません"]]
                                                  [:div {:class "content"}
                                                   [:p "お探しのページは、移動したか削除された可能性があります。"]
                                                   [:p {:lang "en"} "The page you are looking for may have been moved or deleted."]
                                                   [:p [:a {:href "/"} "トップページへ"] " / " [:a {:href (portfolio/urls :ja)} "ポートフォリオ"] " / " [:a {:href (portfolio/urls :en) :lang "en"} "Portfolio"]]]])}))
        site-feed-list (site-feed-entries posts)
        all-site-feeds (into {}
                             (for [{:keys [path title subtitle id alternate-url lang posts]} site-feed-list]
                               [path (fn [_]
                                       (atom-feed posts {:title title
                                                         :subtitle subtitle
                                                         :id id
                                                         :alternate-url alternate-url
                                                         :self-url (str site-url path)
                                                         :lang lang}))]))
        site-extra-feeds (->> site-feed-list
                              (remove #(= "/feed.xml" (:path %)))
                              (mapv (fn [{:keys [title path]}] {:title title :href path})))
        latest-post-date (:date (second (first posts)))
        portfolio-alternates (let [langs (filter #(contains? contents (portfolio/paths %)) [:en :ja])]
                               (when (< 1 (count langs))
                                 (concat (map (fn [lang] [(name lang) (portfolio/urls lang)]) langs)
                                         [["x-default" (portfolio/urls :en)]])))
        privacy-alternates (let [langs (filter #(contains? contents (privacy/paths %)) [:en :ja])]
                             (when (< 1 (count langs))
                               (concat (map (fn [lang] [(name lang) (privacy/urls lang)]) langs)
                                       [["x-default" (privacy/urls :en)]])))
        contents (-> contents
                     (update "/index.html" assoc
                             :description site-description
                             :date latest-post-date
                             :feeds site-extra-feeds)
                     (assoc "/feed/index.html" {:title "フィード"
                                                :description "Conao3 Notes の新着記事を配る Atom フィードの URL と中身。"
                                                :date latest-post-date
                                                :feeds site-extra-feeds
                                                :body-fn #(:body (feed-page ((get all-site-feeds "/feed.xml") nil) posts latest-post-date))}
                            sites/path (sites/page))
                     (merge (into {}
                                  (map (fn [[lang path]]
                                         [path (contributions/page lang contribution-data (portfolio/urls lang))]))
                                  contributions/paths))
                     (update-vals #(cond-> %
                                     (:portfolio? %) (assoc :alternates portfolio-alternates)
                                     (:privacy? %) (assoc :alternates privacy-alternates)
                                     (:translations %) (assoc :alternates (translation-alternates %)))))]
    {:sponsor-redirects (sponsor-redirects entries)
     :pages
     (stasis/merge-page-sources
      (cond->
        {:contents (into {} (map (fn [[path page]]
                                   [path (fn [_]
                                           (let [page (cond-> page
                                                        (:body-fn page) (assoc :body ((:body-fn page))))]
                                             (render-page path (assoc page
                                                                      :inline-css @css
                                                                      :portfolio-href (portfolio-href (:lang page))
                                                                      :contributions-href (contributions-href (:lang page))))))]))
                                 contents)
         :markdown (-> (into {}
                             (map (fn [[path page]] [(markdown-path path) (fn [_] (post-markdown page (:source page)))]))
                             entries)
                       (assoc "/index.md" (fn [_] (index-markdown posts articles))
                              "/404.md" not-found-markdown)
                       (merge (into {}
                                    (map (fn [[lang path]]
                                           [(markdown-path path) (fn [_] (contributions/markdown lang contribution-data))]))
                                    contributions/paths)))
         :org (into {}
                    (map (fn [[path page]]
                           (if-let [{:keys [text]} (get orgs path)]
                             [(org-path path) text]
                             (throw (ex-info (str "No Org subtree (contents.org or articles.org) for " path) {:path path :title (:title page)})))))
                    entries)
         :previews (into {}
                         (mapcat (fn [[path page]]
                                   (for [[source-path text-fn] [[(markdown-path path) #(post-markdown page (:source page))]
                                                                [(org-path path) #(:text (get orgs path))]]]
                                     [(preview-path source-path)
                                      (fn [_]
                                        (let [preview (source-preview-page source-path page (text-fn))]
                                          (render-page (preview-path source-path)
                                                       (assoc preview
                                                              :inline-css @css
                                                              :portfolio-href (portfolio-href (:lang page))
                                                              :contributions-href (contributions-href (:lang page))))))])))
                         entries)
         :agents (merge {"/sitemap.xml" (fn [_] (sitemap-xml (dissoc contents "/404.html")))
                         "/robots.txt" robots-txt
                         "/llms.txt" (fn [_] (llms-txt posts articles))
                         "/llms-full.txt" (fn [_] (llms-full-txt posts articles))}
                        (when-let [txt (ads-txt *adsense-client*)]
                          {"/ads.txt" txt})
                        all-site-feeds)
         :tag-feeds (into {}
                          (for [[tag tagged] (posts-by-tag posts)
                                {:keys [path title subtitle alternate-url lang posts]} (tag-feed-entries tag tagged)]
                            [path (fn [_]
                                    (atom-feed posts {:title title
                                                      :subtitle subtitle
                                                      :id (str site-url path)
                                                      :alternate-url alternate-url
                                                      :self-url (str site-url path)
                                                      :lang lang}))]))
         :og-images (into {}
                          (keep (fn [[path page]]
                                  (when-not (:not-found? page)
                                    [(og-image-path path)
                                     (fn [_] (og-image (cond
                                                         (= path "/index.html") {:title blog-name}
                                                         (:article? page) (assoc page :date (article-date page))
                                                         :else page)))])))
                          contents)
         :spectrum (-> (stasis/slurp-directory "generated/spectrum" #"\.[^.]+$")
                       (update-keys (partial str "/assets/spectrum")))}
        include-public?
        (assoc :public (slurp-binary-directory "resources/public" #"\.[^.]+$"))))}))


(defn site
  ([] (site {:drafts? true}))
  ([opts] (:pages (build-site opts))))


(defn export
  [& _args]
  (let [export-dir "./target"
        load-export-dir #(stasis/slurp-directory export-dir #"\.[^.]+$")
        old-files (load-export-dir)
        {:keys [pages sponsor-redirects]} (build-site {:drafts? false})]
    (stasis/empty-directory! export-dir)
    (println "Exporting...")
    (stasis/export-pages pages "target/" stasis-config)
    (spit (io/file export-dir "_redirects")
          (str (str/trimr (slurp "resources/_redirects")) "\n"
               (str/join (for [[from to] sponsor-redirects]
                           (str from " " to " 302\n")))))
    (io/copy (io/file "resources/_headers") (io/file export-dir "_headers"))
    (println "Export complete:")
    (stasis/report-differences old-files (load-export-dir))))


(def source-mime-types
  {"md" "text/markdown; charset=utf-8"
   "org" "text/plain; charset=utf-8"})


(def ^:private dev-site-cache (atom nil))


(defn- dev-fingerprint
  []
  [(dir-sig "generated/contents" #"\.md$")
   (mapv file-sig org-source-files)
   (file-sig "resources/contributions/data.json")
   (file-sig "resources/contributions/config.json")
   (mapv file-sig stylesheets)
   (dir-sig "generated/spectrum" #"\.[^.]+$")
   (dir-sig "resources/public/img" #"\.[^.]+$")
   (dir-sig "resources/public/assets/maps" #"\.json$")
   (git-head-sig)])


(defn- dev-site
  []
  (let [fp (dev-fingerprint)
        cached @dev-site-cache]
    (if (and cached (= fp (:fingerprint cached)))
      cached
      (locking dev-site-cache
        (let [cached @dev-site-cache]
          (if (and cached (= fp (:fingerprint cached)))
            cached
            (let [entry (assoc (build-site {:drafts? true :include-public? false})
                               :fingerprint fp :rendered (atom {}))]
              (reset! dev-site-cache entry)
              entry)))))))


(defn- realize-dev-page
  [{:keys [pages rendered]} path req]
  (if (contains? @rendered path)
    (get @rendered path)
    (let [pageish (get pages path)
          v (if (fn? pageish) (pageish req) pageish)]
      (swap! rendered assoc path v)
      v)))


(defn- page-response
  [status path raw]
  (let [body (if (bytes? raw) (io/input-stream raw) raw)
        ct (if (str/ends-with? path ".html")
             "text/html; charset=utf-8"
             (mime-type/ext-mime-type path source-mime-types))]
    (cond-> {:status status :body body}
      ct (assoc :headers {"Content-Type" ct}))))


(defn- not-found-response
  [entry req]
  (if (contains? (:pages entry) "/404.html")
    (page-response 404 "/404.html" (realize-dev-page entry "/404.html" req))
    {:status 404 :headers {"Content-Type" "text/html; charset=utf-8"} :body "<h1>Page not found</h1>"}))


(defn- serve-dev-pages
  []
  (fn [req]
    (let [entry (dev-site)
          {:keys [pages sponsor-redirects]} entry
          uri (:uri req)]
      (cond
        (re-find #"^/preview/.*\.(md|org)$" uri)
        (let [target (str uri ".html")]
          (if (contains? pages target)
            (page-response 200 target (realize-dev-page entry target req))
            (not-found-response entry req)))

        (contains? sponsor-redirects uri)
        {:status 302 :headers {"Location" (get sponsor-redirects uri)} :body ""}

        (contains? pages uri)
        (let [raw (realize-dev-page entry uri req)]
          (if (nil? raw)
            (not-found-response entry req)
            (page-response 200 uri raw)))

        (str/ends-with? uri "/")
        (let [target (str uri "index.html")]
          (if (contains? pages target)
            (page-response 200 target (realize-dev-page entry target req))
            (not-found-response entry req)))

        (not (re-find #"\.[^/]*$" uri))
        (let [html-target (str uri ".html")
              dir-target (str uri "/index.html")]
          (cond
            (contains? pages html-target)
            (page-response 200 html-target (realize-dev-page entry html-target req))

            (contains? pages dir-target)
            {:status 301 :headers {"Location" (str uri "/")}}

            :else
            (not-found-response entry req)))

        :else
        (not-found-response entry req)))))


(defn start-server
  [& _args]
  (jetty/run-jetty
    (-> (serve-dev-pages)
        (file/wrap-file "resources/public" {:index-files? false})
        (content-type/wrap-content-type {:mime-types source-mime-types})
        not-modified/wrap-not-modified)
    {:port 8080 :join? false}))
