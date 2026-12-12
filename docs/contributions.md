# OSS contributions

The English and Japanese contribution pages list public GitHub pull requests, issues, and direct commits, GitLab merge requests and issues, GNU Emacs mailing list contributions, and Clojure issue reports (Ask Clojure and Clojure JIRA). The portfolios show selected patches and link to the full list in each language.

## Data and build

- `resources/contributions/config.json` defines the public account, GitLab hosts, public exclusions, and bilingual summaries for selected patches. Each featured URL must resolve to one merged patch.
- `resources/contributions/records.json` contains structured public records. Add GNU Emacs patches and threads to `emacs` with a public Debbugs or emacs-devel URL and the UTC date of your first message on the thread. For merged Emacs patches, also include the full 40-character commit URL. Add Ask Clojure reports (`ask.clojure.org`) and Clojure JIRA tickets (`clojure.atlassian.net/browse/CLJ-*`) to `clojure` with the public URL, UTC creation date, state, and optional JIRA link (`evidence_url` and `evidence_label`). Register other authors' issues in `consulted` with the public issue URL, the UTC date of your first comment, and a public comment URL when available. `historical` contains merged patches whose public links are unavailable, dated by creation date.
- The required `commits` array in `records.json` lists direct GitHub patches. Each record has `kind: "patch"`, `host: "github.com"`, `state: "merged"`, `confirmed: true`, the `repo` as `owner/repo`, the commit `url` with a full lowercase 40-character SHA, a 7 to 10 character SHA prefix as `ref`, the commit `title`, and its UTC `date`. An optional public link, such as a repository README anchor, uses both `evidence_url` and `evidence_label`.
- Items are dated and sorted in descending order by first activity (`created_at` for authored PRs, MRs, and issues, and `date` in `records.json` for GNU Emacs threads, Clojure issue reports, direct commits, consulted issues, and historical patches).
- `judgments` records confirmed dispositions of closed, unmerged pull and merge requests. Key each entry by its canonical URL and use the UTC date from the latest `closed_at` timestamp. Include the public evidence URL and label when available. Review items under `Unverified closed patches` and check the current public status of items under `Orphaned judgments`. If the closure date changes, confirm the disposition for that closure before updating its judgment.
- Run `CONTRIBUTIONS_EXCLUDE_FILE=/path/to/exclude.json nix develop -c make contributions` to fetch and validate all sources. The local JSON file accepts `excludeOwners` and `excludeUrls` arrays. Keep private exclusions in `idea/projects/oss-contribution/exclude.json`. For a public-only update without a local exclusion file, explicitly pass `--no-exclude-file`. Authenticate `gh` or set `GITHUB_TOKEN` for GitHub. GitLab requests are anonymous.
- The updater lists Debbugs bugs marked done that are still open in `records.json` under `Closed Emacs bugs still open in records`. Review each listed record and set `confirmed: true` with `state: "merged"` and the full 40-character commit URL for an adopted patch, or `state: "closed"` with `resolution: "not_adopted"` for an unadopted patch or `resolution: "closed"` for an issue.
- The updater replaces `resources/contributions/data.json` atomically after validation. An imported GitLab merge request with no merge timestamp is represented by the corresponding merged GitHub pull request when the repository, number, title, and creation timestamp agree. Run with `--updated-at YYYY-MM-DD` to set the snapshot date explicitly.
- The portfolio counts merged patches and their repositories. The contribution pages count merged patches, open items, issues, and repositories. Repositories are identified by host and case-insensitive repository name.

## Acceptance checks

| Feature | Action | Expected result |
|---|---|---|
| Validation | Run `node --test scripts/update-contributions.test.mjs` | Exclusion, schema, determinism, consultation, and reopened-patch checks pass |
| Snapshot | Run the refresh twice with the same inputs and UTC date | Both snapshots are byte-identical. Review the unverified and orphaned counts |
| Build | Run `nix develop -c make build`, `nix develop -c make check-images`, and `nix develop -c make check-symbols` | Both languages have a contribution page, linked portfolio section, OGP card, sitemap entry, and links in `llms.txt` and `index.md`. The contribution pages stay out of the blog index and feed, and site sources contain no U+00B7, U+30FB, or U+2014 characters |
| Redirects | Open `/contributions` or `/contributions/` | Both paths return a 301 to `/en/contributions/` |
| Filters | Choose a kind and state, change the year, or search by repository, reference, title, badge, or host | Matching rows and counts update. The URL stores active filters and retains unrelated parameters |
| Restore | Reload a filtered URL or go back or forward | Controls and rows reflect the URL. Invalid kinds, states, and years use the defaults |
| Empty results | Search for a term with no matches, then choose Clear | All rows return, all four filter parameters clear, and focus returns to the first Kind button |
| Narrow screens | Open either language at 390 px | The segmented controls and long titles wrap, with references and dates readable |
| Links and icons | Check a merged Emacs patch, a manually merged patch, an issue, and an archived entry | Issues use issue icons, Emacs entries use a mail icon and link to both the thread and commit, manually merged patches show their badge and direct reference link, and archived entries use plain text and an initial in the icon slot |
| Avatars | Break a GitHub avatar URL and view a GitLab row | The owner initial and GitLab mark fit inside the fixed-size avatar slot |
| Without JavaScript | Disable JavaScript and open either language | The full list and links remain available |
