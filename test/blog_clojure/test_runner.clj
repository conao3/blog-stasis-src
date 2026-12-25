(ns blog-clojure.test-runner
  (:require
    [blog-clojure.core-test]
    [clojure.test :as test]))


(defn -main
  [& _args]
  (let [{:keys [test fail error]} (test/run-tests 'blog-clojure.core-test)]
    (shutdown-agents)
    (System/exit (if (and (pos? test) (zero? (+ fail error))) 0 1))))
