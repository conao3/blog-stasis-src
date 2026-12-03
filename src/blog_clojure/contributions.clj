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


(defn load-data
  []
  (let [{:keys [updated_at items]} (json/read-str (slurp (io/file "resources/contributions/data.json")) :key-fn keyword)
        {:keys [featured]} (json/read-str (slurp (io/file "resources/contributions/config.json")) :key-fn keyword)
        by-url (group-by :url items)
        merged (filter #(= "merged" (:state %)) items)
        repo-count (fn [rows] (count (into #{} (map (juxt :host :repo)) rows)))]
    (when-not (= (count featured) (count (into #{} (map :url) featured)))
      (throw (ex-info "Duplicate featured contribution URL" {:urls (mapv :url featured)})))
    {:updated-at updated_at
     :items items
     :merged-count (count merged)
     :open-count (count (filter #(= "open" (:state %)) items))
     :repo-count (repo-count items)
     :merged-repo-count (repo-count merged)
     :featured (mapv (fn [{:keys [url] :as entry}]
                       (let [[item :as matches] (get by-url url)]
                         (when-not (and (= 1 (count matches)) (= "merged" (:state item)))
                           (throw (ex-info "Featured contribution must resolve to exactly one merged item" {:url url})))
                         (assoc item :summary (select-keys entry [:en :ja]))))
                     featured)}))


(defn- item-number
  [{:keys [host number]}]
  (str (if (= host "github.com") "#" "!") number))


(defn selected
  [lang {:keys [featured merged-count open-count merged-repo-count]}]
  (let [label (fn [ja en] (if (= lang :ja) ja en))]
    [:section
     [:h3 (label "主なコントリビューション" "Selected Contributions")]
     [:p (label (format "外部の公開 OSS リポジトリに累計 %d 件 (%d リポジトリ) の PR / MR がマージされています。代表的なパッチは次のとおりです。" merged-count merged-repo-count)
                (format "%d merged pull and merge requests across %d public open-source repositories. Selected patches:" merged-count merged-repo-count))]
     [:ul
      (for [{:keys [url repo summary] :as item} featured]
        [:li [:a {:href url} (str repo (item-number item))] " — " (summary lang)])]
     [:p [:a {:href (urls lang)}
          (label (format "すべてのコントリビューションを見る (マージ済み %d 件・オープン %d 件) →" merged-count open-count)
                 (format "View all contributions (%d merged, %d open) →" merged-count open-count))]]]))


(def state-icons
  {"merged" "M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z"
   "open" "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"})


(def gitlab-icon
  [:svg {:viewBox "0 0 24 24" :width 24 :height 24}
   [:path {:fill "#e24329" :d "M12 22 16.42 8H7.58Z"}]
   [:path {:fill "#fc6d26" :d "M12 22 2.5 8h5.08ZM12 22 21.5 8h-5.08Z"}]
   [:path {:fill "#fca326" :d "m2.5 8-1.66 5.1a1.1 1.1 0 0 0 .4 1.23L12 22Zm19 0 1.66 5.1a1.1 1.1 0 0 1-.4 1.23L12 22Z"}]
   [:path {:fill "#e24329" :d "M2.5 8 4.62 1.5a.55.55 0 0 1 1.05 0L7.58 8Zm19 0-2.12-6.5a.55.55 0 0 0-1.05 0L16.42 8Z"}]])


(defn- item-row
  [year state-labels {:keys [host repo title url state date avatar] :as item}]
  (let [separator (str/last-index-of repo "/")
        owner (subs repo 0 separator)
        project (subs repo (inc separator))]
    [:li {:class "contribution-item" :data-state state :data-year year :data-search (str repo " " title)}
     [:span {:class "contribution-avatar" :aria-hidden "true"}
      (if avatar
        (list [:span {:class "contribution-avatar-fallback" :hidden true} (str/upper-case (subs owner 0 1))]
              [:img {:src avatar :width 40 :height 40 :loading "lazy" :decoding "async" :alt ""}])
        gitlab-icon)]
     [:div {:class "contribution-main"}
      [:div {:class "contribution-title"}
       [:svg {:viewBox "0 0 16 16" :width 16 :height 16 :aria-hidden "true"}
        [:path {:d (state-icons state)}]]
       [:span {:class "visually-hidden"} (state-labels state)]
       [:a {:href url} title]]
      [:div {:class "contribution-repo"}
       [:a {:href (str "https://" host "/" repo)}
        [:span {:class "contribution-owner"} owner]
        [:span {:class "contribution-repo-slash"} "/"]
        project]
       (when-not (= host "github.com")
         [:span {:class "contribution-host"} host])]]
     [:div {:class "contribution-meta"}
      [:a {:href url :aria-label (str repo " " (item-number item))} (item-number item)]
      [:time {:datetime date} date]]]))


(defn page
  [lang {:keys [updated-at merged-count open-count repo-count items]} portfolio-url]
  (let [label (fn [ja en] (if (= lang :ja) ja en))
        title (label "OSS コントリビューション" "OSS Contributions")
        state-labels {"all" (label "すべて" "All")
                      "merged" (label "マージ済み" "Merged")
                      "open" (label "オープン" "Open")}
        rows-by-year (group-by #(subs (:date %) 0 4) items)
        years (sort #(compare %2 %1) (keys rows-by-year))]
    {:title title
     :description (label "外部の公開 OSS リポジトリに送った PR と MR の一覧。"
                         "Pull and merge requests submitted to public open-source repositories.")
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
                [:p (label (format "マージ済み %d 件・オープン %d 件・%d リポジトリ" merged-count open-count repo-count)
                           (format "%d merged · %d open · %d repositories" merged-count open-count repo-count))]
                [:div {:class "contributions-header-meta"}
                 [:span (label "最終更新 " "Updated ") [:time {:datetime updated-at} updated-at]]
                 [:a {:href portfolio-url} (label "ポートフォリオへ戻る" "Back to portfolio")]]]]
              [:div {:class "contributions-controls" :hidden true}
               [:div {:class "contributions-state" :role "group" :aria-label (label "状態で絞り込む" "Filter by status")}
                (for [[state total] [["all" (count items)] ["merged" merged-count] ["open" open-count]]]
                  [:button {:type "button" :data-state state :aria-pressed (str (= state "all"))}
                   (str (state-labels state) " (" total ")")])]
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
                   (map #(item-row year state-labels %) (rows-by-year year))]])]])}))
