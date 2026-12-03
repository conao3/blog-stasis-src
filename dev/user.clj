(ns user
  (:require
    [blog-clojure.core :as blog-clojure]
    [clojure.java.shell :as shell]))


(defonce server (atom nil))


(defn go
  []
  (when @server
    (.stop @server))
  (->> (blog-clojure/start-server)
       (reset! server)))


(defn generate-css
  []
  (let [{:keys [exit err]} (shell/sh "node" "scripts/build-spectrum-tokens.mjs")]
    (when-not (zero? exit)
      (throw (ex-info err {:exit exit})))))
