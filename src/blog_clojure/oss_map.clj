(ns blog-clojure.oss-map
  (:require
    [clojure.data.json :as json]
    [clojure.java.io :as io]
    [clojure.string :as str]
    [hiccup2.core :as hiccup]))


(def site-url "https://s.conao3.com")


(defn load-map
  [resource-path]
  (if-let [resource (io/resource resource-path)]
    (json/read-str (slurp resource) :key-fn keyword)
    (throw (ex-info (str "Canvas map data not found: " resource-path) {:resource resource-path}))))


(defn map-resource
  [map-name]
  (str "public/assets/maps/" map-name ".json"))


(defn localized
  [value ja?]
  (if (map? value) (if ja? (:ja value) (:en value)) value))


(defn node-label
  [node ja?]
  (or (localized (:label node) ja?) (:id node)))


(defn render-map
  [data {:keys [id lang heading intro show-header? param aria-label]}]
  (let [ja? (= lang :ja)
        label (fn [ja en] (if ja? ja en))
        text (fn [item] (if ja? (:ja item) (:en item)))
        by-id (into {} (map (juxt :id identity) (:nodes data)))
        map-label (or aria-label (label "OSS のつながりの図" "Project map"))]
    [:section (cond-> (if id {:id id} {})
                true (assoc :class "oss-map" :data-oss-map "true" :data-lang (name lang))
                param (assoc :data-param param))
     (when show-header? [:h3 heading])
     (when intro [:p intro])
     [:div {:class "oss-map-frame" :hidden true :aria-label map-label}
      [:div {:class "oss-map-bar"}
       [:div {:class "oss-map-areas" :role "group" :aria-label (label "分野へ移動" "Go to area")}
        (for [[i group] (map-indexed vector (:groups data))]
          [:button {:type "button" :data-area i} (text group)])]
       [:div {:class "oss-map-zoom"}
        [:button {:type "button" :data-action "zoom-out" :aria-label (label "縮小" "Zoom out")} "−"]
        [:span {:class "oss-map-scale" :aria-live "polite"} "100%"]
        [:button {:type "button" :data-action "zoom-in" :aria-label (label "拡大" "Zoom in")} "+"]
        [:button {:type "button" :data-action "fit"} (label "全体" "Fit")]
        [:button {:type "button" :data-action "expand" :aria-pressed "false"} (label "全画面" "Full view")]]]
      [:div {:class "oss-map-body"}
       [:div {:class "oss-map-viewport" :tabindex 0 :aria-label map-label}
        [:div {:class "oss-map-world"}]]
       [:aside {:class "oss-map-detail" :hidden true :aria-live "polite"}]]]
     [:details {:class "oss-map-list"}
      [:summary (label "一覧で見る" "View as a list")]
      (for [[i group] (map-indexed vector (:groups data))]
        (list
          [:h4 (text group)]
          [:ul
           (for [node (:nodes data)
                 :when (= i (:group node))
                 :let [url (localized (:url node) ja?)
                       post (localized (:post node) ja?)]]
             [:li [:a {:href url} (node-label node ja?)] (label "：" ": ") (text node)
              (when (and post (not= post url))
                (list " " [:a {:href post} (label "（記事）" "(post)")]))
              (when-let [edges (seq (filter #(= (:id node) (:from %)) (:edges data)))]
                [:ul
                 (for [edge edges
                       :let [target (by-id (:to edge))
                             target-url (localized (:url target) ja?)]]
                   [:li "→ " [:a {:href target-url} (node-label target ja?)]
                    (label (str "（" (:ja edge) "）") (str " (" (:en edge) ")"))])])])]))]
     [:script {:type "application/json" :class "oss-map-data"} (hiccup/raw (json/write-str data :escape-unicode false))]]))


(def embed-pattern
  #"<div class=\"canvas-map-embed\" data-map=\"([a-z0-9-]+)\"></div>")


(defn embedded-map
  [map-name]
  (load-map (map-resource map-name)))


(defn expand-canvas-maps
  [html lang]
  (let [lang (if (= (name (or lang "ja")) "en") :en :ja)]
    (str/replace (or html "") embed-pattern
                 (fn [[_ map-name]]
                   (str (hiccup/html (render-map (embedded-map map-name)
                                                 {:lang lang :param (str "map-" map-name)})))))))


(defn absolute-url
  [href]
  (if (str/starts-with? href "/") (str site-url href) href))


(defn map-markdown
  [data lang]
  (let [ja? (= lang :ja)
        text (fn [item] (if ja? (:ja item) (:en item)))
        by-id (into {} (map (juxt :id identity) (:nodes data)))
        link (fn [node] (str "[" (node-label node ja?) "](" (absolute-url (localized (:url node) ja?)) ")"))]
    (str/join
      "\n\n"
      (concat
        (for [[i group] (map-indexed vector (:groups data))]
          (str "**" (text group) "**\n\n"
               (str/join "\n"
                         (for [node (:nodes data)
                               :when (= i (:group node))
                               :let [url (localized (:url node) ja?)
                                     post (localized (:post node) ja?)]]
                           (str "- " (link node) (if ja? "：" ": ") (text node)
                                (when (and post (not= post url))
                                  (str " ([" (if ja? "記事" "post") "](" (absolute-url post) "))")))))))
        (when (seq (:edges data))
          [(str "**" (if ja? "つながり" "Relationships") "**\n\n"
                (str/join "\n"
                          (for [edge (:edges data)]
                            (str "- " (node-label (by-id (:from edge)) ja?) " → " (node-label (by-id (:to edge)) ja?)
                                 (if ja? (str "（" (:ja edge) "）") (str " (" (:en edge) ")"))))))])))))


(defn plain-markdown-canvas-maps
  [md lang]
  (let [lang (if (= (name (or lang "ja")) "en") :en :ja)]
    (str/replace (or md "") embed-pattern
                 (fn [[_ map-name]] (map-markdown (embedded-map map-name) lang)))))


(defn extract-primary-canvas-map
  [html lang]
  (let [html (or html "")
        matcher (re-matcher embed-pattern html)]
    (if (.find matcher)
      (let [lang (if (= (name (or lang "ja")) "en") :en :ja)
            map-name (.group matcher 1)
            rest-html (str (subs html 0 (.start matcher)) (subs html (.end matcher)))]
        {:canvas-map (str (hiccup/html (render-map (embedded-map map-name)
                                                   {:lang lang :param (str "map-" map-name)})))
         :body (expand-canvas-maps rest-html lang)})
      {:canvas-map nil
       :body (expand-canvas-maps html lang)})))
