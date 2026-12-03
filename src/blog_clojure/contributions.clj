(ns blog-clojure.contributions
  (:require
    [clojure.data.json :as json]
    [clojure.java.io :as io]
    [clojure.string :as str]
    [hiccup2.core :as hiccup]))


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
          "github.com" (when (re-matches #"/[\w.-]+/[\w.-]+/(pull|issues)/[1-9]\d*" path)
                         (str/lower-case key))
          ("gitlab.com" "gitlab.gnome.org")
          (when (re-matches #"/[\w.-]+(/[\w.-]+)+/-/merge_requests/[1-9]\d*" path) key)
          "debbugs.gnu.org" (when (and (= path "/cgi/bugreport.cgi")
                                      (re-matches #"bug=[1-9]\d*" (or (.getRawQuery uri) "")))
                              (str key "?" (.getRawQuery uri)))
          "lists.gnu.org" (when (re-matches #"/archive/html/emacs-devel/\d{4}-(0[1-9]|1[0-2])/msg\d+\.html" path)
                            key)
          nil)))))


(defn load-data
  []
  (let [{:keys [updated_at items]} (json/read-str (slurp (io/file "resources/contributions/data.json")) :key-fn keyword)
        {:keys [featured]} (json/read-str (slurp (io/file "resources/contributions/config.json")) :key-fn keyword)
        by-url (group-by (comp item-key :url) items)
        kind-counts (frequencies (map :kind items))
        state-counts (frequencies (map :state items))
        merged (filter #(and (= "patch" (:kind %)) (= "merged" (:state %))) items)
        repo-count (fn [rows] (count (into #{} (map (juxt :repo_host (comp str/lower-case :repo))) rows)))]
    (doseq [{:keys [id kind state resolution]} items]
      (when-not (contains? (get resolution-matrix [kind state]) resolution)
        (throw (ex-info "Invalid contribution kind, state, or resolution" {:id id}))))
    (when-not (= (count featured) (count (into #{} (map (comp item-key :url)) featured)))
      (throw (ex-info "Duplicate featured contribution URL" {})))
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


(defn selected
  [lang {:keys [featured merged-count open-count merged-repo-count issue-count ml-count]}]
  (let [label (fn [ja en] (if (= lang :ja) ja en))]
    [:section
     [:h3 (label "主なコントリビューション" "Selected Contributions")]
     [:p (label (format "外部 OSS の %2$d リポジトリで %1$d 件のパッチが採用されました。" merged-count merged-repo-count)
                (format "%d patches adopted across %d public open-source repositories." merged-count merged-repo-count))]
     [:ul
      (for [{:keys [url repo ref summary]} featured]
        [:li [:a {:href url} (str repo ref)] ": " (summary lang)])]
     [:p [:a {:href (urls lang)}
          (label (format "すべてのコントリビューションを見る (採用 %d 件・オープン %d 件・Issue %d 件・Emacs ML %d 件) →"
                         merged-count open-count issue-count ml-count)
                 (format "View all contributions (%d adopted, %d open, %d issues, %d Emacs ML) →"
                         merged-count open-count issue-count ml-count))]]]))


(def state-icons
  {"merged" "M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z"
   "open" "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"})


(def gitlab-icon
  [:svg {:viewBox "0 0 24 24" :width 24 :height 24}
   [:path {:fill "#e24329" :d "M12 22 16.42 8H7.58Z"}]
   [:path {:fill "#fc6d26" :d "M12 22 2.5 8h5.08ZM12 22 21.5 8h-5.08Z"}]
   [:path {:fill "#fca326" :d "m2.5 8-1.66 5.1a1.1 1.1 0 0 0 .4 1.23L12 22Zm19 0 1.66 5.1a1.1 1.1 0 0 1-.4 1.23L12 22Z"}]
   [:path {:fill "#e24329" :d "M2.5 8 4.62 1.5a.55.55 0 0 1 1.05 0L7.58 8Zm19 0-2.12-6.5a.55.55 0 0 0-1.05 0L16.42 8Z"}]])


(def emacs-icon
  [:svg {:viewBox "0 0 24 24" :width 22 :height 22 :fill "none" :stroke "currentColor" :stroke-width 1.5}
   [:rect {:x 3 :y 5 :width 18 :height 14 :rx 2}]
   [:path {:d "m4 7 8 6 8-6"}]])


(def resolution-labels
  {"effectively_merged" ["実質マージ" "Effectively merged"]
   "resolved_elsewhere" ["別実装で解決" "Resolved elsewhere"]
   "consolidated" ["別 PR へ統合" "Consolidated"]
   "self_closed" ["自己クローズ" "Self-closed"]
   "not_adopted" ["未採用" "Not adopted"]
   "unverified" ["未確認" "Unverified"]
   "completed" ["完了" "Completed"]
   "not_planned" ["対応予定なし" "Not planned"]
   "closed" ["終了" "Closed"]})


(defn- badge
  [tone text]
  [:span {:class (str "contribution-badge " tone)} text])


(defn- item-row
  [year state-labels label {:keys [source host repo_host repo ref title url kind state date avatar resolution
                                  commit_url evidence_url evidence_label comment_url consulted unavailable]}]
  (let [separator (str/last-index-of repo "/")
        owner (subs repo 0 separator)
        project (subs repo (inc separator))
        initial (str/upper-case (subs owner 0 1))
        repo-label (list [:span {:class "contribution-owner"} owner]
                         [:span {:class "contribution-repo-slash"} "/"]
                         project)]
    [:li {:class "contribution-item" :data-kind kind :data-state state :data-year year
          :data-search (str repo " " title " " ref)}
     [:span {:class "contribution-avatar" :aria-hidden "true"}
      (if unavailable
        [:span {:class "contribution-avatar-fallback"} initial]
        (case source
          "emacs" emacs-icon
          "gitlab" gitlab-icon
          "github" (list [:span {:class "contribution-avatar-fallback" :hidden true} initial]
                         [:img {:src avatar :width 40 :height 40 :loading "lazy" :decoding "async" :alt ""}])))]
     [:div {:class "contribution-main"}
      [:div {:class "contribution-title"}
       [:svg {:viewBox "0 0 16 16" :width 16 :height 16 :aria-hidden "true"}
        [:path {:d (get state-icons state "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM5 7.25h6v1.5H5z")}]]
       [:span {:class "visually-hidden"} (state-labels state)]
       (if unavailable [:span title] [:a {:href url} title])]
      [:div {:class "contribution-repo"}
       (if unavailable
         [:span {:class "contribution-repo-name"} repo-label]
         [:a {:class "contribution-repo-name" :href (str "https://" repo_host "/" repo)} repo-label])
       (when (= source "gitlab") (badge "neutral" host))
       (when (= kind "issue") (badge "neutral" "Issue"))
       (when (= source "emacs") (badge "blue" "Emacs ML"))
       (when consulted (badge "blue" (label "相談" "Consulted")))
       (when unavailable (badge "neutral" (label "公開リンクなし" "Link unavailable")))
       (when-let [[ja en] (resolution-labels resolution)]
         (badge (if (= resolution "effectively_merged") "purple" "neutral") (label ja en)))
       (when (and evidence_url (not unavailable))
         [:a {:class "contribution-proof" :href evidence_url}
          (str (label "根拠 " "Evidence ") evidence_label)])
       (when (and comment_url (not unavailable))
         [:a {:class "contribution-proof" :href comment_url} (label "コメント" "Comment")])]]
     [:div {:class "contribution-meta"}
      (if unavailable [:span ref] [:a {:href url :aria-label (str repo " " ref)} ref])
      (when (and commit_url (not unavailable))
        [:a {:class "contribution-proof" :href commit_url :aria-label (label "採用コミット" "Adopted commit")}
         (subs (last (str/split commit_url #"/")) 0 10)])
      [:time {:datetime date} date]]]))


(defn- filter-group
  [field accessible-label choices counts labels total]
  [:div {:class (str "contributions-" (name field)) :role "group" :aria-label accessible-label}
   (for [value choices]
     [:button {:type "button" (keyword (str "data-" (name field))) value :aria-pressed (str (= value "all"))}
      (str (labels value) " (" (if (= value "all") total (get counts value 0)) ")")])])


(defn page
  [lang {:keys [updated-at merged-count open-count issue-count ml-count repo-count items kind-counts state-counts]} portfolio-url]
  (let [label (fn [ja en] (if (= lang :ja) ja en))
        title (label "OSS コントリビューション" "OSS Contributions")
        state-labels {"all" (label "すべて" "All")
                      "merged" (label "マージ済み" "Merged")
                      "open" (label "オープン" "Open")
                      "closed" (label "クローズ済み" "Closed")}
        kind-labels {"all" (label "すべて" "All")
                     "patch" (label "パッチ" "Patches")
                     "issue" (label "Issue" "Issues")}
        rows-by-year (group-by #(subs (:date %) 0 4) items)
        years (sort #(compare %2 %1) (keys rows-by-year))]
    {:title title
     :description (label "外部 OSS へのパッチ、Issue、GNU Emacs メーリングリストでの貢献一覧。"
                         "Patches, issues, and GNU Emacs mailing list contributions to public open-source projects.")
     :lang (name lang)
     :og-type "website"
     :date updated-at
     :alternates alternates
     :body (hiccup/html
             [:article {:class "contributions" :data-contributions "true"}
              [:nav {:class "portfolio-lang" :aria-label (label "ページの言語" "Page language")}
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
                              [(format "採用 %d 件" merged-count)
                               (format "オープン %d 件" open-count)
                               (format "Issue %d 件" issue-count)
                               (format "Emacs ML %d 件" ml-count)
                               (format "%d リポジトリ" repo-count)]
                              [(format "%d adopted" merged-count)
                               (format "%d open" open-count)
                               (format "%d issues" issue-count)
                               (format "%d Emacs ML" ml-count)
                               (format "%d repositories" repo-count)])]
                   [:li stat])]
                [:div {:class "contributions-header-meta"}
                 [:span (label "最終更新 " "Updated ") [:time {:datetime updated-at} updated-at]]
                 [:a {:href portfolio-url} (label "ポートフォリオへ戻る" "Back to portfolio")]]]]
              [:div {:class "contributions-controls" :hidden true}
               (filter-group :kind (label "種類で絞り込む" "Filter by kind")
                             ["all" "patch" "issue"] kind-counts kind-labels (count items))
               (filter-group :state (label "状態で絞り込む" "Filter by status")
                             ["all" "merged" "open" "closed"] state-counts state-labels (count items))
               [:label {:class "visually-hidden" :for "contributions-year"} (label "年で絞り込む" "Filter by year")]
               [:div {:class "contributions-year-wrap"}
                [:select {:id "contributions-year"}
                 [:option {:value ""} (label "すべての年" "All years")]
                 (for [year years]
                   [:option {:value year} (str year " (" (count (rows-by-year year)) ")")])]
                [:svg {:viewBox "0 0 10 10" :width 10 :height 10 :aria-hidden "true" :focusable "false"}
                 [:path {:d "m7.96531,5.17798c.01245-.05957.03369-.11743.03369-.17798s-.02124-.11841-.03369-.17798c-.0105-.05029-.0105-.10205-.03003-.15015-.02344-.05811-.06812-.10669-.10449-.15942-.02905-.04224-.04639-.08997-.08374-.12769-.00122-.00122-.00293-.00146-.00415-.00269s-.00146-.00293-.00269-.00415L3.61521.30273c-.34375-.33984-.89746-.33691-1.2373.00684s-.33691.89844.00684,1.2373l3.49536,3.45312-3.49536,3.45312c-.34375.33887-.34668.89355-.00684,1.2373.1709.17285.39648.25977.62207.25977.22168,0,.44434-.08398.61523-.25293l4.125-4.0752c.00122-.00122.00146-.00293.00269-.00415s.00293-.00146.00415-.00269c.03735-.03772.05469-.08545.08374-.12769.03638-.05273.08105-.10132.10449-.15942.01953-.0481.01953-.09985.03003-.15015Z" :fill "currentColor"}]]]
               [:label {:class "visually-hidden" :for "contributions-search"}
                (label "リポジトリ名やタイトルで検索" "Search by repository or title")]
               [:div {:class "contributions-search-wrap"}
                [:svg {:viewBox "0 0 20 20" :width 16 :height 16 :aria-hidden "true" :focusable "false"}
                 [:path {:d "m18.53027,17.46973l-5.08325-5.08325c.96936-1.20142,1.55298-2.72644,1.55298-4.38647,0-3.85938-3.14062-7-7-7S1,4.14062,1,8s3.14062,7,7,7c1.66003,0,3.18506-.58362,4.38647-1.55298l5.08325,5.08325c.14648.14648.33789.21973.53027.21973s.38379-.07324.53027-.21973c.29297-.29297.29297-.76758,0-1.06055Zm-10.53027-3.96973c-3.03223,0-5.5-2.46777-5.5-5.5s2.46777-5.5,5.5-5.5,5.5,2.46777,5.5,5.5-2.46777,5.5-5.5,5.5Z" :fill "currentColor"}]]
                [:input {:id "contributions-search" :type "search" :placeholder (label "リポジトリ名やタイトルで検索" "Search repositories or titles")}]]]
              [:p {:class "contributions-result-count" :aria-live "polite" :aria-atomic "true"
                   :data-count-template (label "{total} 件中 {count} 件を表示" "Showing {count} of {total}")}]
              [:div {:class "contributions-empty" :hidden true}
               [:p (label "条件に一致するコントリビューションがありません。" "No contributions match these filters.")]
               [:button {:type "button"} (label "リセット" "Reset")]]
              [:div {:class "contributions-list"}
               (for [year years]
                 [:section {:class "contributions-year" :data-year year}
                  [:h2 year " " [:span {:class "contributions-year-count"} (count (rows-by-year year))]]
                  [:ul {:class "contributions-items"}
                   (map #(item-row year state-labels label %) (rows-by-year year))]])]])}))
