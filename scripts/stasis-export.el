;;; stasis-export.el --- Org export backend for blog-stasis-src  -*- lexical-binding: t; -*-

;;; Commentary:

;; Shared by contents.org (blog posts) and articles.org (articles).
;; Each file loads this file from its first `#+begin_src elisp' block.

;;; Code:

(require 'ox-md)
(require 'ox-html)

(defconst stasis-export-root
  (file-name-directory
   (directory-file-name
    (file-name-directory (or load-file-name buffer-file-name default-directory))))
  "Root directory of the blog-stasis-src repository.")

(org-export-define-derived-backend 'stasis-md 'md
  :options-alist '((:draft "DRAFT" nil nil t) (:lang "LANG" nil nil t) (:original "ORIGINAL" nil nil t) (:summary "SUMMARY" nil nil t) (:tags "TAGS" nil nil split) (:updated "UPDATED" nil nil t))
  :translate-alist
  '((template . stasis-md-template)
    (link . stasis-md-link)
    (latex-fragment . stasis-md-latex)
    (latex-environment . stasis-md-latex)
    (footnote-reference . stasis-md-footnote-reference)
    (src-block . stasis-md-src-block)
    (line-break . stasis-md-line-break)
    (paragraph . stasis-md-paragraph)
    (table . stasis-md-table)))

(defconst stasis-md-paragraph-break "\nSTASIS-MD-PARAGRAPH-BREAK\n")

(defun stasis-md-line-break (_line-break _contents _info)
  stasis-md-paragraph-break)

(defun stasis-md-paragraph (paragraph contents info)
  (string-replace stasis-md-paragraph-break "\n\n" (org-md-paragraph paragraph contents info)))

(defun stasis-md-table (table contents info)
  "Export TABLE via `org-md--convert-to-html' and normalize root-relative hrefs."
  (string-replace "href=\"file:///" "href=\"/"
                  (org-md--convert-to-html table contents info)))

(defun stasis-md-template (contents info)
  (concat
   (format "Title: %s\n" (car (plist-get info :title)))
   (if (car (plist-get info :date)) (format "Date: %s\n" (car (plist-get info :date))) "")
   (if (plist-get info :updated) (format "Updated: %s\n" (plist-get info :updated)) "")
   (if (plist-get info :draft) "Draft: true\n" "")
   (if (plist-get info :lang) (format "Lang: %s\n" (plist-get info :lang)) "")
   (if (plist-get info :original) (format "Original: %s\n" (plist-get info :original)) "")
   (if (plist-get info :tags) (format "Tags: %s\n" (string-join (plist-get info :tags) " ")) "")
   (if (plist-get info :summary) (format "Summary: %s\n" (plist-get info :summary)) "")
   "\n\n"
   contents))

(defun stasis-md-latex (element _contents _info)
  (let* ((value (string-trim (org-element-property :value element)))
         (environment (eq (org-element-type element) 'latex-environment))
         (display (or environment (string-prefix-p "$$" value) (string-prefix-p "\\[" value)))
         (tex (cond
               (environment value)
               ((string-prefix-p "$$" value) (substring value 2 -2))
               ((string-prefix-p "$" value) (substring value 1 -1))
               ((string-match-p "\\`\\\\[([]" value) (substring value 2 -2))))
         (data (and tex (base64-encode-string (encode-coding-string tex 'utf-8) t))))
    (cond
     ((not tex) value)
     (environment (format "<div class=\"math display\" data-tex=\"%s\"></div>\n" data))
     (t (format "<span class=\"math%s\" data-tex=\"%s\"></span>" (if display " display" "") data)))))

(defun stasis-md-src-block (src-block _contents info)
  (let ((language (or (org-element-property :language src-block) ""))
        (code (org-export-format-code-default src-block info))
        (longest 2)
        (start 0))
    (while (string-match "`+" code start)
      (setq longest (max longest (length (match-string 0 code)))
            start (match-end 0)))
    (let ((fence (make-string (1+ longest) ?`)))
      (format "%s%s\n%s%s" fence language code fence))))

(defun stasis-md-footnote-reference (reference contents info)
  (let* ((definition (org-export-get-footnote-definition reference info))
         (body (string-trim (org-export-data definition info)))
         (body (replace-regexp-in-string "\n\\(?:[ \t]*\n\\)+" "<br>" body))
         (body (replace-regexp-in-string "[ \t]*\n[ \t]*" " " body))
         (html (org-html-footnote-reference reference contents info)))
    (string-match "<a id=\"\\([^\"]+\\)\" class=\"footref\" href=\"[^\"]*\" role=\"doc-backlink\">\\([^<]*\\)</a>" html)
    (let ((id (match-string 1 html))
          (number (match-string 2 html)))
      (format "<span class=\"footnote\">%s<span class=\"footnote-body\" id=\"%s-body\" popover>%s</span></span>"
              (replace-match (format "<button type=\"button\" id=\"%s\" class=\"footref\" popovertarget=\"%s-body\">%s</button>" id id number) t t html)
              id body))))

(org-link-set-parameters "github")

(defconst stasis-md-github-mark
  "<svg class=\"github-card-mark\" viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656\"/></svg>")

(defconst stasis-md-github-star-icon
  "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z\"/></svg>")

(defconst stasis-md-github-language-colors
  '(("C" . "#555555")
    ("C++" . "#f34b7d")
    ("Clojure" . "#db5855")
    ("Emacs Lisp" . "#c065db")
    ("Go" . "#00ADD8")
    ("Java" . "#b07219")
    ("JavaScript" . "#f1e05a")
    ("Lean" . "#3d6ac9")
    ("Nix" . "#7e7eff")
    ("PHP" . "#4F5D95")
    ("Python" . "#3572A5")
    ("Rust" . "#dea584")
    ("Shell" . "#89e051")
    ("TypeScript" . "#3178c6")))

(defun stasis-md-github-card (path desc)
  (let* ((parts (split-string path "::"))
         (repo (car parts))
         (language (cadr parts))
         (color (cdr (assoc language stasis-md-github-language-colors)))
         (owner (car (split-string repo "/")))
         (name (cadr (split-string repo "/"))))
    (concat
     (format "<div class=\"github-card\" data-repo=\"%s\"><a href=\"https://github.com/%s\">" repo repo)
     (format "<span class=\"github-card-name\">%s<span>%s/<strong>%s</strong></span></span>" stasis-md-github-mark owner name)
     (if desc
         (format "<span class=\"github-card-description\">%s</span>" (org-html-encode-plain-text (string-trim desc)))
       "")
     "<span class=\"github-card-footer\">"
     (if language
         (format "<span class=\"github-card-language\"><span class=\"github-card-language-color\"%s></span>%s</span>"
                 (if color (format " style=\"background-color: %s\"" color) "")
                 language)
       "<span></span>")
     (format "<span class=\"github-card-star\">%s<span>Star</span><span class=\"github-card-star-count\" hidden></span></span>" stasis-md-github-star-icon)
     "</span></a></div>")))

(org-link-set-parameters "tweet")

(defconst stasis-md-x-logo
  "<svg class=\"tweet-card-logo\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z\"/></svg>")

(defun stasis-md-tweet-time (id)
  (let ((ms (+ (ash (string-to-number id) -22) 1288834974657)))
    (seconds-to-time (/ ms 1000))))

(defun stasis-md-tweet-card (path desc)
  (let* ((parts (split-string path "::"))
         (status (car parts))
         (zone (or (cadr parts) "Asia/Tokyo"))
         (user (car (split-string status "/")))
         (id (cadr (split-string status "/")))
         (name (or (caddr parts) (if (string= user "conao_3") "conao3" user)))
         (avatar (if (string= user "conao_3")
                     "/assets/icon.jpg"
                   (let ((file (format "/img/tweet-avatar-%s.jpg" user)))
                     (and (file-exists-p (concat "resources/public" file)) file))))
         (time (stasis-md-tweet-time id))
         (images (seq-filter
                  (lambda (file) (file-exists-p (concat "resources/public" file)))
                  (mapcar (lambda (n) (format "/img/tweet-%s-%d.jpg" id n)) '(1 2 3 4)))))
    (concat
     (format "<div class=\"tweet-card\"><a href=\"https://x.com/%s/status/%s\">" user id)
     "<span class=\"tweet-card-header\">"
     (if avatar (format "<img class=\"tweet-card-avatar\" src=\"%s\" alt=\"\">" avatar) "")
     (format "<span class=\"tweet-card-author\"><strong>%s</strong><span>@%s</span></span>"
             (org-html-encode-plain-text name) user)
     stasis-md-x-logo
     "</span>"
     (if desc
         (mapconcat (lambda (line) (format "<span class=\"tweet-card-text\">%s</span>" (org-html-encode-plain-text line)))
                    (split-string (string-trim desc) "\n" t "[ \t]+")
                    "")
       "")
     (if images
         (concat (format "<span class=\"tweet-card-media\" data-count=\"%d\">" (length images))
                 (mapconcat (lambda (src) (format "<img src=\"%s\" alt=\"ポストの画像\" loading=\"lazy\">" src)) images "")
                 "</span>")
       "")
     (format "<time class=\"tweet-card-time\" datetime=\"%s\">%s</time>"
             (format-time-string "%FT%T%z" time zone)
             (format-time-string "%Y-%m-%d %H:%M" time zone))
     "</a></div>")))

(org-link-set-parameters "youtube")

(defconst stasis-md-play-icon
  "<svg class=\"youtube-card-play\" viewBox=\"0 0 68 48\" aria-hidden=\"true\"><path class=\"youtube-card-play-bg\" d=\"M66.52 7.74c-.78-2.93-2.49-5.41-5.42-6.19C55.79.13 34 0 34 0S12.21.13 6.9 1.55c-2.93.78-4.63 3.26-5.42 6.19C.06 13.05 0 24 0 24s.06 10.95 1.48 16.26c.78 2.93 2.49 5.41 5.42 6.19C12.21 47.87 34 48 34 48s21.79-.13 27.1-1.55c2.93-.78 4.64-3.26 5.42-6.19C67.94 34.95 68 24 68 24s-.06-10.95-1.48-16.26z\"/><path fill=\"#fff\" d=\"M45 24 27 14v20z\"/></svg>")

(defun stasis-md-youtube-card (id desc)
  (concat
   (format "<div class=\"youtube-card\" data-id=\"%s\"><a href=\"https://www.youtube.com/watch?v=%s\">" id id)
   "<span class=\"youtube-card-thumb\">"
   (format "<img src=\"/img/youtube-%s.jpg\" alt=\"動画のサムネイル\" loading=\"lazy\">" id)
   stasis-md-play-icon
   "</span>"
   (if desc
       (format "<span class=\"youtube-card-title\">%s</span>" (org-html-encode-plain-text (string-trim desc)))
     "")
   "</a></div>"))

(org-link-set-parameters "speakerdeck")

(defconst stasis-md-speakerdeck-icon
  "<svg class=\"speakerdeck-card-icon\" viewBox=\"0 0 16 16\" aria-hidden=\"true\"><path d=\"M2 2.5A1.5 1.5 0 0 1 3.5 1h9A1.5 1.5 0 0 1 14 2.5v8A1.5 1.5 0 0 1 12.5 12H8.75v1.75l2.15 1.15a.5.5 0 1 1-.47.88L8 14.5l-2.43 1.28a.5.5 0 1 1-.47-.88l2.15-1.15V12H3.5A1.5 1.5 0 0 1 2 10.5v-8Zm1.5-.5a.5.5 0 0 0-.5.5v8a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5v-8a.5.5 0 0 0-.5-.5h-9Zm3 2.25 4 2.25-4 2.25v-4.5Z\"/></svg>")

(defun stasis-md-speakerdeck-card (path desc)
  (let* ((parts (split-string path "::"))
         (slug (car parts))
         (id (cadr parts))
         (thumb (and id
                     (let ((file (format "/img/speakerdeck-%s.jpg" id)))
                       (and (file-exists-p (concat "resources/public" file)) file)))))
    (concat
     (format "<div class=\"speakerdeck-card\"%s><a href=\"https://speakerdeck.com/%s\">"
             (if id (format " data-id=\"%s\"" id) "")
             slug)
     (if thumb
         (format "<span class=\"speakerdeck-card-thumb\"><img src=\"%s\" alt=\"スライドの表紙\" loading=\"lazy\"></span>" thumb)
       "")
     (if desc
         (format "<span class=\"speakerdeck-card-title\">%s</span>" (org-html-encode-plain-text (string-trim desc)))
       "")
     "<span class=\"speakerdeck-card-footer\">"
     (format "<span class=\"speakerdeck-card-source\">%s<span>Speaker Deck</span></span>" stasis-md-speakerdeck-icon)
     (format "<span class=\"speakerdeck-card-slug\">%s</span>" (org-html-encode-plain-text slug))
     "</span></a></div>")))

(org-link-set-parameters "canvas-map")

(defun stasis-md-canvas-map (name)
  (unless (string-match-p "\\`[a-z0-9-]+\\'" name)
    (user-error "Invalid canvas map name: %s (use [a-z0-9-]+)" name))
  (format "<div class=\"canvas-map-embed\" data-map=\"%s\"></div>" name))

(org-link-set-parameters "sanlab")

(defun stasis-md-sanlab-embed (path desc)
  (let* ((direct-url (if (string-prefix-p "http" path)
                         path
                       (format "https://sanlab.sancode.dev/embed/%s" path)))
         (iframe-url (cond
                      ((string-match-p "[?&]boot=" direct-url) direct-url)
                      ((string-match-p "\\?" direct-url) (concat direct-url "&boot=click"))
                      (t (concat direct-url "?boot=click"))))
         (en-p (string-match-p "[?&]lang=en\\(?:&\\|\\'\\)" direct-url))
         (title (if (and desc (not (string-empty-p (string-trim desc))))
                    (string-trim desc)
                  (if en-p "Interactive browser Linux terminal" "ブラウザ内の実験環境")))
         (open-label (if en-p "Open in new tab" "別タブで開く"))
         (enc-iframe-url (org-html-encode-plain-text iframe-url))
         (enc-direct-url (org-html-encode-plain-text direct-url))
         (enc-title (org-html-encode-plain-text title)))
    (concat
     "<div class=\"sanlab-embed sanlab-embed-active\">"
     (format "<iframe class=\"sanlab-embed-frame\" src=\"%s\" title=\"%s\" loading=\"lazy\" allow=\"clipboard-read; clipboard-write\" referrerpolicy=\"strict-origin-when-cross-origin\" allowfullscreen></iframe>"
             enc-iframe-url enc-title)
     (format "<div class=\"sanlab-embed-footer\"><a href=\"%s\" target=\"_blank\" rel=\"noopener noreferrer\">%s</a></div>"
             enc-direct-url open-label)
     "</div>")))

(defun stasis-md-link (link desc info)
  (let ((type (org-element-property :type link)))
    (cond
     ((string= type "canvas-map")
      (stasis-md-canvas-map (org-element-property :path link)))
     ((string= type "sanlab")
      (stasis-md-sanlab-embed (org-element-property :path link) desc))
     ((string= type "github")
      (stasis-md-github-card (org-element-property :path link) desc))
     ((string= type "tweet")
      (stasis-md-tweet-card (org-element-property :path link) desc))
     ((string= type "youtube")
      (stasis-md-youtube-card (org-element-property :path link) desc))
     ((string= type "speakerdeck")
      (stasis-md-speakerdeck-card (org-element-property :path link) desc))
     ((and (string= type "file")
           (string-prefix-p "/" (org-element-property :path link)))
      (let ((path (org-element-property :path link)))
        (format "[%s](%s)" (or desc path) path)))
     ((string= type "file")
      (let* ((path (org-element-property :path link))
             (new-path (file-relative-name (expand-file-name path)
                                           (file-name-directory (expand-file-name (plist-get info :output-file)))))
             (new-link (org-element-copy link)))
        (org-element-put-property new-link :path new-path)
        (org-md-link new-link desc info)))
     (t (org-md-link link desc info)))))

(defun my/stasis-export ()
  "Export each top-level heading of the current Org file to its own file."
  (interactive)
  (save-excursion
    (goto-char (point-min))
    (while (re-search-forward "^\\* " nil t)
      (org-narrow-to-subtree)
      (unless (org-in-commented-heading-p)
        (let* ((file (org-export-output-file-name ".md" 'subtree))
               (dir (and file (file-name-directory file))))
          (when file
            (message "Exporting %s..." file)
            (when (and dir (not (file-directory-p dir)))
              (make-directory dir 'parents))
            (org-export-to-file 'stasis-md file nil 'subtree))))
      (widen))))

(defun my/stasis-new (title)
  "Create a new blog post heading with properties."
  (interactive "sTitle: ")
  (let* ((random-id (mapconcat (lambda (_) (format "%x" (random 16))) (make-list 6 nil) ""))
         (date (format-time-string "%Y-%m-%d %H:%M"))
         (year (format-time-string "%Y"))
         (file-name (format "generated/contents/blog/%s/%s" year random-id)))
    (goto-char (point-max))
    (when (re-search-backward "^\\* COMMENT Local variables" nil t)
      (beginning-of-line))
    (insert (format "* %s\n:properties:\n:export_file_name: %s\n:export_date: %s\n:export_updated: %s\n:end:\n\n"
                    title file-name date date))))

(defun my/stasis-new-article (title slug &optional lang original)
  "Create a new article heading in articles.org with properties.
TITLE is the heading, SLUG is the URL slug, LANG is \"en\" for an
English article, and ORIGINAL is the path of the Japanese article."
  (interactive
   (let* ((title (read-string "Title: "))
          (slug (read-string "Slug: "))
          (lang (completing-read "Lang (empty for ja): " '("" "en") nil t))
          (lang (unless (string-empty-p lang) lang))
          (original (when lang (read-string "Original (e.g. /article/<slug>, empty for none): "))))
     (list title slug lang (unless (string-empty-p (or original "")) original))))
  (unless (string-match-p "\\`[a-z0-9][a-z0-9-]*\\'" slug)
    (user-error "Invalid slug: %s (use [a-z0-9][a-z0-9-]*)" slug))
  (when (member slug '("index" "en"))
    (user-error "Reserved slug: %s" slug))
  (let ((date (format-time-string "%Y-%m-%d %H:%M"))
        (file-name (format "generated/contents/article/%s%s" (if (equal lang "en") "en/" "") slug)))
    (pop-to-buffer-same-window (find-file-noselect (expand-file-name "articles.org" stasis-export-root)))
    (goto-char (point-max))
    (if (re-search-backward "^\\* COMMENT Local variables" nil t)
        (beginning-of-line)
      (goto-char (point-max)))
    (insert (format "* %s\n:properties:\n:export_file_name: %s\n:export_updated: %s\n%s%s:end:\n\n"
                    title file-name date
                    (if lang (format ":export_lang: %s\n" lang) "")
                    (if original (format ":export_original: %s\n" original) "")))))

(provide 'stasis-export)

;;; stasis-export.el ends here
