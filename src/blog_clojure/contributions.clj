(ns blog-clojure.contributions
  (:require
    [clojure.data.json :as json]
    [clojure.java.io :as io]
    [clojure.string :as str]
    [hiccup2.core :as hiccup]))


(def site-url "https://s.conao3.com")


(def urls
  {:en "/en/contributions/"
   :ja "/ja/contributions/"})


(def paths
  (update-vals urls #(str % "index.html")))


(def alternates
  [["en" (urls :en)] ["ja" (urls :ja)] ["x-default" (urls :en)]])


(def resolution-matrix
  {["patch" "merged"] #{nil "effectively_merged"}
   ["patch" "open"] #{nil}
   ["patch" "closed"] #{"resolved_elsewhere" "consolidated" "self_closed" "not_adopted" "unverified"}
   ["issue" "open"] #{nil}
   ["issue" "closed"] #{nil "completed" "not_planned" "closed"}})


(defn- item-key
  [url]
  (when url
    (let [uri (java.net.URI. url)
          host (some-> (.getHost uri) str/lower-case)
          path (str/replace (or (.getRawPath uri) "") #"/+$" "")
          key (str "https://" host path)]
      (when (and (= "https" (some-> (.getScheme uri) str/lower-case)) (nil? (.getUserInfo uri)) (#{-1 443} (.getPort uri)))
        (case host
          "github.com" (when (re-matches #"/[\w.-]+/[\w.-]+/(?:(?:pull|issues)/[1-9]\d*|(?i:commit/[0-9a-f]{40}))" path)
                         (str/lower-case key))
          ("gitlab.com" "gitlab.gnome.org")
          (or (when (re-matches #"/[\w.-]+(/[\w.-]+)+/-/merge_requests/[1-9]\d*" path) key)
              (when-let [[_ repo _ num] (re-matches #"/([\w.-]+(?:/[\w.-]+)+)/-/(issues|work_items)/([1-9]\d*)" path)]
                (str "https://" host "/" repo "/-/issues/" num)))
          "debbugs.gnu.org" (when (and (= path "/cgi/bugreport.cgi")
                                      (re-matches #"bug=[1-9]\d*" (or (.getRawQuery uri) "")))
                              (str key "?" (.getRawQuery uri)))
          "lists.gnu.org" (when (re-matches #"/archive/html/emacs-devel/\d{4}-(0[1-9]|1[0-2])/msg\d+\.html" path)
                            key)
          "ask.clojure.org" (when-let [[_ id] (re-matches #"/index\.php/([1-9]\d*)(?:/[\w-]+)?" path)]
                              (str "https://ask.clojure.org/index.php/" id))
          "clojure.atlassian.net" (when (re-matches #"/browse/CLJ-[1-9]\d*" path) key)
          ("bugzilla.mozilla.org" "bugs.webkit.org")
          (when (= path "/show_bug.cgi")
            (when-let [[_ id] (re-find #"(?:^|&)id=([1-9]\d*)(?:&|$)" (or (.getRawQuery uri) ""))]
              (str key "?id=" id)))
          "issues.chromium.org" (when (re-matches #"/issues/[1-9]\d*" path) key)
          nil)))))


(def ^:private blog-path
  #"/blog/\d{4}/[0-9a-f]{6}")


(def ^:private owner-avatars
  {"emacs-mirror" "/assets/emacs.png"})


(defn- article-index
  [articles]
  (reduce (fn [index {:keys [urls en ja]}]
            (when-not (and (sequential? urls) (seq urls) (string? en) (string? ja)
                           (re-matches blog-path en) (re-matches blog-path ja))
              (throw (ex-info "Invalid contribution article entry" {:urls urls})))
            (reduce (fn [index url]
                      (let [key (item-key url)]
                        (when (or (nil? key) (contains? index key))
                          (throw (ex-info "Invalid or duplicate contribution article URL" {:url url})))
                        (assoc index key {:en en :ja ja})))
                    index
                    urls))
          {}
          articles))


(defn load-data
  []
  (let [{:keys [updated_at items]} (json/read-str (slurp (io/file "resources/contributions/data.json")) :key-fn keyword)
        {:keys [featured articles]} (json/read-str (slurp (io/file "resources/contributions/config.json")) :key-fn keyword)
        article-by-key (article-index articles)
        items (mapv (fn [{:keys [url repo unavailable] :as item}]
                      (let [owner (some-> repo (str/split #"/" 2) first str/lower-case)
                            custom-avatar (when-not unavailable (owner-avatars owner))]
                        (cond-> item
                          custom-avatar (assoc :avatar custom-avatar)
                          (some-> url item-key article-by-key) (assoc :article (article-by-key (item-key url))))))
                    items)
        by-url (group-by (comp item-key :url) items)
        kind-counts (frequencies (map :kind items))
        state-counts (frequencies (map :state items))
        merged (filter #(and (= "patch" (:kind %)) (= "merged" (:state %))) items)
        repo-count (fn [rows] (count (into #{} (map (juxt :repo_host (comp str/lower-case :repo))) rows)))]
    (doseq [{:keys [id avatar]} items
            :when (and (string? avatar) (str/starts-with? avatar "/assets/"))]
      (when-not (.isFile (io/file "resources/public" (subs avatar 1)))
        (throw (ex-info "Contribution avatar file is missing" {:id id :avatar avatar}))))
    (doseq [{:keys [id kind state resolution]} items]
      (when-not (contains? (get resolution-matrix [kind state]) resolution)
        (throw (ex-info "Invalid contribution kind, state, or resolution" {:id id}))))
    (when-not (= (count featured) (count (into #{} (map (comp item-key :url)) featured)))
      (throw (ex-info "Duplicate featured contribution URL" {})))
    (doseq [key (keys article-by-key)]
      (when-not (= 1 (count (get by-url key)))
        (throw (ex-info "Contribution article URL must resolve to exactly one item" {:url key}))))
    {:updated-at updated_at
     :items items
     :kind-counts kind-counts
     :state-counts state-counts
     :merged-count (count merged)
     :open-count (get state-counts "open" 0)
     :issue-count (get kind-counts "issue" 0)
     :ml-count (count (filter #(= "emacs" (:source %)) items))
     :repo-count (repo-count items)
     :merged-repo-count (repo-count merged)
     :featured (mapv (fn [{:keys [url] :as entry}]
                       (let [key (item-key url)
                             [item :as matches] (get by-url key)]
                         (when-not (and key (= 1 (count matches)) (= "patch" (:kind item)) (= "merged" (:state item)))
                           (throw (ex-info "Featured contribution must resolve to exactly one merged patch" {:url url})))
                         (assoc item :summary (select-keys entry [:en :ja]))))
                     featured)}))


(defn- format-ref
  [repo ref]
  (if (re-find #"^[#!]" ref)
    (str repo ref)
    (str repo " " ref)))


(defn selected
  [lang {:keys [featured merged-count open-count merged-repo-count]}]
  (let [label (fn [ja en] (if (= lang :ja) ja en))]
    [:section
     [:h3 (label "他の OSS への貢献" "Selected Contributions")]
     [:p (label (format "他の OSS に %d 件 (%d リポジトリ) のパッチがマージされています。" merged-count merged-repo-count)
                (format "%d merged patches across %d open-source repositories." merged-count merged-repo-count))]
     [:ul
      (for [{:keys [url repo ref summary]} featured]
        [:li [:a {:href url} (format-ref repo ref)] ": " (summary lang)])]
     [:p [:a {:href (urls lang)}
          (label (format "すべての貢献を見る (マージ済み %d 件、オープン %d 件) →"
                         merged-count open-count)
                 (format "See all contributions (%d merged, %d open) →"
                         merged-count open-count))]]]))


(def item-icons
  {["patch" "merged"] "M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z"
   ["patch" "open"] "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"
   ["patch" "closed"] "M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 5.5a.75.75 0 0 1 .75.75v3.378a2.251 2.251 0 1 1-1.5 0V7.25a.75.75 0 0 1 .75-.75Zm-2.03-5.28a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L10.56 3.5l1.22 1.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L9.5 4.56l-1.22 1.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L8.44 3.5 7.22 2.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L9.5 2.44l1.22-1.22ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm-9.5-9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z"
   ["issue" "open"] "M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z"
   ["issue" "closed"] "M11.28 6.78a.75.75 0 0 0-1.06-1.06L7.25 8.69 5.78 7.22a.75.75 0 0 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0l3.5-3.5ZM16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0Zm-1.5 0a6.5 6.5 0 1 0-13 0 6.5 6.5 0 0 0 13 0Z"
   ["issue" "not_planned"] "M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm9.78-2.22-5.5 5.5a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l5.5-5.5a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Z"})


(def gitlab-icon
  [:svg {:viewBox "0 0 24 24" :width 24 :height 24}
   [:path {:fill "#e24329" :d "M12 22 16.42 8H7.58Z"}]
   [:path {:fill "#fc6d26" :d "M12 22 2.5 8h5.08ZM12 22 21.5 8h-5.08Z"}]
   [:path {:fill "#fca326" :d "m2.5 8-1.66 5.1a1.1 1.1 0 0 0 .4 1.23L12 22Zm19 0 1.66 5.1a1.1 1.1 0 0 1-.4 1.23L12 22Z"}]
   [:path {:fill "#e24329" :d "M2.5 8 4.62 1.5a.55.55 0 0 1 1.05 0L7.58 8Zm19 0-2.12-6.5a.55.55 0 0 0-1.05 0L16.42 8Z"}]])


(def resolution-labels
  {"effectively_merged" ["手動マージ" "Manually merged"]
   "resolved_elsewhere" ["別 PR で解決" "Fixed elsewhere"]
   "consolidated" ["別 PR に統合" "Superseded"]
   "self_closed" ["取り下げ" "Withdrawn"]
   "completed" ["完了" "Completed"]
   "not_planned" ["見送り" "Not planned"]})


(def tracker-labels
  {"bugzilla.mozilla.org" "Bugzilla"
   "bugs.webkit.org" "WebKit Bugzilla"
   "issues.chromium.org" "Chromium"})


(defn- badge
  [tone text]
  [:span {:class (str "contribution-badge " tone)} text])


(defn- short-sha
  [commit-url]
  (subs (last (str/split commit-url #"/")) 0 10))


(defn- item-row
  [lang year state-labels label {:keys [source host repo_host repo ref title url kind state date avatar resolution
                                       commit_url commit_urls evidence_url evidence_label comment_url consulted unavailable
                                       article]}]
  (let [separator (str/last-index-of repo "/")
        owner (subs repo 0 separator)
        project (subs repo (inc separator))
        initial (str/upper-case (subs owner 0 1))
        repo-label (list [:span {:class "contribution-owner"} owner]
                         [:span {:class "contribution-repo-slash"} "/"]
                         project)
        icon-key (if (and (= kind "issue") (= state "closed") (= resolution "not_planned"))
                   ["issue" "not_planned"]
                   [kind state])
        commits (or (seq commit_urls) (when commit_url [commit_url]))
        resolution-label (when-let [[ja en] (resolution-labels resolution)] (label ja en))
        search-terms (remove str/blank?
                             (concat
                               [repo title ref
                                (when (= source "gitlab") host)
                                (when (= source "emacs") "Emacs ML")
                                (when (= source "clojure")
                                  (if (= host "clojure.atlassian.net")
                                    "Clojure JIRA clojure.atlassian.net"
                                    "Ask Clojure ask.clojure.org"))
                                (when (= source "tracker") (str (tracker-labels host) " " host))
                                (when (and article (not unavailable)) (label "記事" "Article"))
                                (when unavailable (label "アーカイブ" "Archived"))
                                resolution-label
                                (when (and evidence_url (not unavailable)) evidence_label)
                                (when (and consulted (not unavailable)) (label "コメント" "Comment"))]
                               (when-not unavailable (map short-sha commits))))]
    [:li {:class "contribution-item" :data-kind kind :data-state state :data-year year
          :data-resolution resolution :data-search (str/join " " search-terms)}
     [:span {:class "contribution-avatar" :aria-hidden "true"}
      (if unavailable
        [:span {:class "contribution-avatar-fallback"} initial]
        (case source
          "gitlab" gitlab-icon
          ("github" "clojure" "emacs" "tracker")
          (if avatar
            (list [:span {:class "contribution-avatar-fallback" :hidden true} initial]
                  [:img {:src avatar :width 40 :height 40 :loading "lazy" :decoding "async" :alt ""}])
            [:span {:class "contribution-avatar-fallback"} initial])))]
     [:div {:class "contribution-main"}
      [:div {:class "contribution-title"}
       [:svg {:viewBox "0 0 16 16" :width 16 :height 16 :aria-hidden "true"}
        [:path {:d (get item-icons icon-key)}]]
       [:span {:class "visually-hidden"} (state-labels state)]
       (if unavailable [:span title] [:a {:href url} title])]
      [:div {:class "contribution-repo"}
       (if unavailable
         [:span {:class "contribution-repo-name"} repo-label]
         [:a {:class "contribution-repo-name" :href (str "https://" repo_host "/" repo)} repo-label])
       (when (= source "gitlab") (badge "neutral" host))
       (when (and (= kind "issue") (not (#{"emacs" "clojure" "tracker"} source))) (badge "neutral" "Issue"))
       (when (= source "emacs") (badge "blue" "Emacs ML"))
       (when (= source "clojure")
         (badge "blue" (if (= host "clojure.atlassian.net") "Clojure JIRA" "Ask Clojure")))
       (when (= source "tracker") (badge "blue" (tracker-labels host)))
       (when unavailable (badge "neutral" (label "アーカイブ" "Archived")))
       (when-let [[ja en] (resolution-labels resolution)]
         (badge (if (= resolution "effectively_merged") "purple" "neutral") (label ja en)))
       (when (and evidence_url (not unavailable))
         [:a {:class "contribution-proof" :href evidence_url} evidence_label])
       (when (and consulted (not unavailable))
         (if comment_url
           [:a {:class "contribution-proof" :href comment_url} (label "コメント" "Comment")]
           (badge "blue" (label "コメント" "Commented"))))
       (when (and article (not unavailable))
         [:a {:class "contribution-article" :href (article lang)} (label "記事" "Article")])]]
     [:div {:class "contribution-meta"}
      (if unavailable [:span ref] [:a {:href url :aria-label (str repo " " ref)} ref])
      (when-not unavailable
        (for [commit-url commits
              :let [sha (short-sha commit-url)]]
          [:a {:class "contribution-proof" :href commit-url :aria-label (str (label "コミット " "Commit ") sha)}
           sha]))
      [:time {:datetime date} date]]]))


(defn- filter-group
  [field accessible-label choices counts labels total]
  [:div {:class (str "contributions-" (name field)) :role "group" :aria-label accessible-label}
   (for [value choices]
     [:button {:type "button" (keyword (str "data-" (name field))) value :data-label (labels value)
               :aria-pressed (str (= value "all"))}
      (str (labels value) " (" (if (= value "all") total (get counts value 0)) ")")])])


(def quick-filters
  [["GNU Emacs" "emacs-mirror/emacs"]
   ["Clojure" "clojure/clojure"]
   ["Temporal" "temporal"]
   ["PCRE2" "PCRE2Project/pcre2"]
   ["clj-kondo" "clj-kondo"]
   ["babashka" "babashka"]
   ["NixOS" "NixOS/"]
   ["Cask" "cask/"]])


(defn- merged-patch?
  [{:keys [kind state]}]
  (and (= "patch" kind) (= "merged" state)))


(defn- percent
  [n total]
  (String/format java.util.Locale/ROOT "%.1f%%" (to-array [(* 100.0 (/ n (max total 1)))])))


(defn- year-chart
  [lang label rows-by-year]
  (let [years (sort (keys rows-by-year))
        stats (into {} (map (fn [year]
                              (let [rows (rows-by-year year)]
                                [year {:total (count rows) :merged (count (filter merged-patch? rows))}])))
                    years)
        peak (apply max 1 (map :total (vals stats)))]
    [:div {:class "contributions-chart"}
     [:div {:class "contributions-chart-bars" :role "group" :aria-label (label "年別の貢献数" "Contributions by year")}
      (for [year years
            :let [{:keys [total merged]} (stats year)
                  description (if (= lang :ja)
                                (format "%s 年: %d 件 (マージ済みパッチ %d 件)" year total merged)
                                (format "%s: %d %s (%d merged %s)" year total
                                        (if (= total 1) "contribution" "contributions")
                                        merged (if (= merged 1) "patch" "patches")))]]
        [:button {:type "button" :class "contributions-bar" :data-year-bar year :aria-pressed "false"
                  :aria-label description :title description :disabled true
                  :style (str "--bar-total: " (percent total peak) "; --bar-merged: " (percent merged peak))}
         [:span {:class "contributions-bar-track" :aria-hidden "true"}
          [:span {:class "contributions-bar-total"}]
          [:span {:class "contributions-bar-merged"}]]
         [:span {:class "contributions-bar-year" :aria-hidden "true"}
          [:span {:class "contributions-bar-century"} (subs year 0 2)]
          (subs year 2)]])]
     [:ul {:class "contributions-chart-legend"}
      [:li [:span {:class "contributions-legend-merged" :aria-hidden "true"}] (label "マージ済みパッチ" "Merged patches")]
      [:li [:span {:class "contributions-legend-other" :aria-hidden "true"}] (label "その他" "Other")]]]))


(defn- commit-links
  [label commits]
  (for [commit-url commits
        :let [sha (short-sha commit-url)]]
    [:a {:class "contribution-proof" :href commit-url :aria-label (str (label "コミット " "Commit ") sha)} sha]))


(defn- highlights
  [lang label featured]
  [:section {:class "contributions-highlights" :aria-labelledby "contributions-highlights-title"}
   [:h2 {:id "contributions-highlights-title"} (label "主な貢献" "Selected Contributions")]
   [:ul {:class "contributions-highlights-list"}
    (for [{:keys [url repo ref avatar commit_urls summary article]} featured]
      [:li {:class "contributions-highlight"}
       [:div {:class "contributions-highlight-head"}
        (when avatar
          [:img {:src avatar :width 24 :height 24 :decoding "async" :alt ""}])
        [:a {:class "contributions-highlight-ref" :href url} (format-ref repo ref)]
        (commit-links label commit_urls)
        (when article
          [:a {:class "contribution-article" :href (article lang)} (label "記事" "Article")])]
       [:p (summary lang)]])]])


(defn page
  [lang {:keys [updated-at merged-count open-count issue-count repo-count items kind-counts state-counts featured]} portfolio-url]
  (let [label (fn [ja en] (if (= lang :ja) ja en))
        title (label "OSS コントリビューション" "OSS Contributions")
        state-labels {"all" (label "すべて" "All")
                      "merged" (label "マージ済み" "Merged")
                      "open" (label "オープン" "Open")
                      "closed" (label "クローズ" "Closed")}
        kind-labels {"all" (label "すべて" "All")
                     "patch" (label "パッチ" "Patches")
                     "issue" (label "Issue" "Issues")}
        rows-by-year (group-by #(subs (:date %) 0 4) items)
        years (sort #(compare %2 %1) (keys rows-by-year))]
    {:title title
     :description (label "他の公開 OSS へ送った PR、MR、Issue、GNU Emacs パッチ、Clojure やブラウザエンジンのバグ報告とパッチの一覧。"
                         "Pull requests, merge requests, issues, GNU Emacs patches, and bug reports for Clojure and browser engines across open-source projects.")
     :lang (name lang)
     :og-type "website"
     :date updated-at
     :alternates alternates
     :markdown? true
     :contributions? true
     :body (hiccup/html
             [:article {:class "contributions" :data-contributions "true"}
              [:nav {:class "portfolio-lang" :aria-label (label "言語" "Language")}
               (for [[code language] [[:ja "Japanese"] [:en "English"]]]
                 (if (= code lang)
                   [:span {:aria-current "page"} language]
                   [:a {:href (urls code) :hreflang (name code)} language]))]
              [:header
               [:img {:class "portfolio-icon" :src "/assets/icon.jpg" :width 72 :height 72 :alt ""}]
               [:div
                [:h1 title]
                [:ul {:class "contributions-stats"}
                 (for [stat (if (= lang :ja)
                              [(format "マージ済み %d 件" merged-count)
                               (format "オープン %d 件" open-count)
                               (format "Issue %d 件" issue-count)
                               (format "%d リポジトリ" repo-count)]
                              [(format "%d merged" merged-count)
                               (format "%d open" open-count)
                               (format "%d issues" issue-count)
                               (format "%d repositories" repo-count)])]
                   [:li stat])]
                [:div {:class "contributions-header-meta"}
                 [:span (label "最終更新 " "Updated ") [:time {:datetime updated-at} updated-at]]
                 [:a {:href portfolio-url} (label "ポートフォリオへ戻る" "Back to portfolio")]
                 [:a {:href (str (urls lang) "index.md") :type "text/markdown"} ".md"]]]]
              (year-chart lang label rows-by-year)
              (when (seq featured) (highlights lang label featured))
              [:div {:class "contributions-controls" :hidden true}
               (filter-group :kind (label "種別" "Kind")
                             ["all" "patch" "issue"] kind-counts kind-labels (count items))
               (filter-group :state (label "状態" "Status")
                             ["all" "merged" "open" "closed"] state-counts state-labels (count items))
               [:label {:class "visually-hidden" :for "contributions-year"} (label "年" "Year")]
               [:div {:class "contributions-year-wrap"}
                [:select {:id "contributions-year"}
                 [:option {:value ""} (label "すべての年" "All years")]
                 (for [year years]
                   [:option {:value year} (str year " (" (count (rows-by-year year)) ")")])]
                [:svg {:viewBox "0 0 10 10" :width 10 :height 10 :aria-hidden "true" :focusable "false"}
                 [:path {:d "m7.96531,5.17798c.01245-.05957.03369-.11743.03369-.17798s-.02124-.11841-.03369-.17798c-.0105-.05029-.0105-.10205-.03003-.15015-.02344-.05811-.06812-.10669-.10449-.15942-.02905-.04224-.04639-.08997-.08374-.12769-.00122-.00122-.00293-.00146-.00415-.00269s-.00146-.00293-.00269-.00415L3.61521.30273c-.34375-.33984-.89746-.33691-1.2373.00684s-.33691.89844.00684,1.2373l3.49536,3.45312-3.49536,3.45312c-.34375.33887-.34668.89355-.00684,1.2373.1709.17285.39648.25977.62207.25977.22168,0,.44434-.08398.61523-.25293l4.125-4.0752c.00122-.00122.00146-.00293.00269-.00415s.00293-.00146.00415-.00269c.03735-.03772.05469-.08545.08374-.12769.03638-.05273.08105-.10132.10449-.15942.01953-.0481.01953-.09985.03003-.15015Z" :fill "currentColor"}]]]
               [:label {:class "visually-hidden" :for "contributions-search"}
                (label "リポジトリや件名で検索" "Filter by repo or title")]
               [:div {:class "contributions-search-wrap"}
                [:svg {:viewBox "0 0 20 20" :width 16 :height 16 :aria-hidden "true" :focusable "false"}
                 [:path {:d "m18.53027,17.46973l-5.08325-5.08325c.96936-1.20142,1.55298-2.72644,1.55298-4.38647,0-3.85938-3.14062-7-7-7S1,4.14062,1,8s3.14062,7,7,7c1.66003,0,3.18506-.58362,4.38647-1.55298l5.08325,5.08325c.14648.14648.33789.21973.53027.21973s.38379-.07324.53027-.21973c.29297-.29297.29297-.76758,0-1.06055Zm-10.53027-3.96973c-3.03223,0-5.5-2.46777-5.5-5.5s2.46777-5.5,5.5-5.5,5.5,2.46777,5.5,5.5-2.46777,5.5-5.5,5.5Z" :fill "currentColor"}]]
                [:input {:id "contributions-search" :type "search" :placeholder (label "リポジトリや件名で検索" "Filter by repo or title")}]
                [:kbd {:class "search-kbd" :aria-hidden "true"} "/"]]]
              [:div {:class "contributions-quick" :role "group" :aria-label (label "プロジェクトで絞り込む" "Filter by project") :hidden true}
               (for [[text query] quick-filters]
                 [:button {:type "button" :data-quick-query query :aria-pressed "false"} text])]
              [:p {:class "contributions-result-count" :aria-live "polite" :aria-atomic "true"
                   :data-count-template (label "{count} / {total} 件" "{count} of {total}")}]
              [:div {:class "contributions-empty" :hidden true}
               [:p (label "一致する項目がありません。" "No matching contributions.")]
               [:button {:type "button"} (label "クリア" "Clear")]]
              [:div {:class "contributions-list"}
               (for [year years]
                 [:section {:class "contributions-year" :data-year year}
                  [:h2 year " " [:span {:class "contributions-year-count"} (count (rows-by-year year))]]
                  [:ul {:class "contributions-items"}
                   (map #(item-row lang year state-labels label %) (rows-by-year year))]])]])}))


(defn- md-escape
  [text]
  (str/replace (str text) #"([\\`*_\[\]<>|])" "\\\\$1"))


(defn- md-link
  [text url]
  (if url
    (str "[" (md-escape text) "](" url ")")
    (md-escape text)))


(defn- md-extras
  [label {:keys [commit_urls article unavailable]} lang]
  (when-not unavailable
    (str (when (seq commit_urls)
           (str " " (label "コミット: " "Commits: ")
                (str/join ", " (map #(md-link (short-sha %) %) commit_urls))))
         (when article
           (str " " (label "記事: " "Article: ") site-url (article lang))))))


(defn markdown
  [lang {:keys [updated-at merged-count open-count issue-count repo-count items featured]}]
  (let [label (fn [ja en] (if (= lang :ja) ja en))
        page-url (str site-url (urls lang))
        portfolio-url (str site-url "/" (name lang) "/portfolio/")
        state-labels {"merged" (label "マージ済み" "Merged")
                      "open" (label "オープン" "Open")
                      "closed" (label "クローズ" "Closed")}
        kind-labels {"patch" (label "パッチ" "patch")
                     "issue" (label "Issue" "issue")}
        repo-rows (->> items
                       (group-by (juxt :repo_host (comp str/lower-case :repo)))
                       vals
                       (map (fn [[{:keys [repo_host repo]} :as rows]]
                              {:repo (if (= repo_host "github.com") repo (str repo_host "/" repo))
                               :url (str "https://" repo_host "/" repo)
                               :merged (count (filter merged-patch? rows))
                               :total (count rows)}))
                       (sort-by (juxt (comp - :merged) (comp - :total) (comp str/lower-case :repo)))
                       (take 15))
        rows-by-year (group-by #(subs (:date %) 0 4) items)]
    (str "# " (label "OSS コントリビューション" "OSS Contributions") "\n\n"
         "URL: " page-url "\n"
         (label "最終更新: " "Updated: ") updated-at "\n"
         (label "著者" "Author") ": conao3 (Naoya Yamashita)\n"
         (label "ポートフォリオ: " "Portfolio: ") portfolio-url "\n\n"
         (if (= lang :ja)
           (format "マージ済みパッチ %d 件、オープン %d 件、Issue %d 件、%d リポジトリ。\n\n"
                   merged-count open-count issue-count repo-count)
           (format "%d merged patches, %d open items, %d issues, %d repositories.\n\n"
                   merged-count open-count issue-count repo-count))
         "## " (label "主な貢献" "Selected Contributions") "\n\n"
         (str/join (for [{:keys [url repo ref summary] :as item} featured]
                     (str "- " (md-link (format-ref repo ref) url) ": " (md-escape (summary lang))
                          (md-extras label item lang) "\n")))
         "\n## " (label "主なリポジトリ" "Top Repositories") "\n\n"
         (str/join (for [{:keys [repo url merged total]} repo-rows]
                     (str "- " (md-link repo url) ": "
                          (if (= lang :ja)
                            (format "マージ済み %d 件 / 全 %d 件" merged total)
                            (format "%d merged / %d total" merged total))
                          "\n")))
         "\n## " (label "年別サマリー" "Yearly Summary") "\n\n"
         (label "| 年 | マージ済みパッチ | 合計 |\n" "| Year | Merged patches | Total |\n")
         "|---|---:|---:|\n"
         (str/join (for [year (sort #(compare %2 %1) (keys rows-by-year))
                         :let [rows (rows-by-year year)]]
                     (str "| " year " | " (count (filter merged-patch? rows)) " | " (count rows) " |\n")))
         "\n## " (label "最近の活動" "Recent Activity") "\n\n"
         (str/join (for [{:keys [date state kind repo ref title url unavailable] :as item} (take 30 items)]
                     (str "- " date " " (md-link (format-ref repo ref) (when-not unavailable url))
                          " " (md-escape title)
                          " (" (if (= lang :ja)
                                 (if (and (= state "merged") (= kind "patch"))
                                   "マージ済みパッチ"
                                   (str (state-labels state) "、" (kind-labels kind)))
                                 (str (state-labels state) " " (kind-labels kind))) ")"
                          (md-extras label item lang) "\n"))))))
