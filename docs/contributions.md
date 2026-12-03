# OSS contributions

The English and Japanese contribution pages list public GitHub pull requests and GitLab merge requests, grouped by year. Each portfolio shows eight selected patches and the merged totals, with a link to the full list in the same language.

## Data and build

- `resources/contributions/config.json` defines the public account, GitLab hosts, exclusions, and bilingual summaries for selected patches. Each selected URL must resolve to one merged entry.
- `nix develop -c make contributions` fetches GitHub search results with `is:public` and uses anonymous requests for GitLab. Set `GITHUB_TOKEN` or authenticate `gh` with GitHub. Set `CONTRIBUTIONS_EXCLUDE_FILE` or pass `--exclude-file <path>` to `scripts/update-contributions.mjs` to apply a local JSON file with `excludeOwners` and `excludeUrls` arrays. Review the newly encountered repositories printed by the updater before publishing.
- The updater replaces `resources/contributions/data.json` after all sources complete successfully. A GitLab merge request without a merge timestamp whose repository, number, title, and creation timestamp match a public GitHub pull request is skipped as an imported duplicate.
- Stasis reads the snapshot and config on each site generation. The portfolio counts only merged entries and repositories with a merge. The contribution pages count all listed repositories.

| Feature | Action | Expected result |
|---|---|---|
| Snapshot | Run `nix develop -c make contributions` | The snapshot contains unique public URLs, and stdout shows the previous and current totals and newly encountered repositories |
| Build | Run `nix develop -c make build` and `nix develop -c make check-images` | Both languages have a contribution page, linked portfolio section, OGP card, sitemap entry, and links in `llms.txt` and `index.md`. The contribution pages stay out of the blog index and feed |
| Redirects | Open `/contributions` or `/contributions/` | Both paths return a 301 to `/en/contributions/` |
| Filters | Choose a state, change the year, or search by repository or title | Matching rows, year counts, and the result count update. The URL contains active filters |
| Restore | Reload a filtered URL or go back or forward | The controls and visible rows reflect the URL. Invalid states and years fall back to defaults |
| Empty results | Search for a term with no matches, then choose Reset | All rows return and filter parameters are cleared |
| Narrow screens | Open either language at 390 px | Long titles and repository names wrap within the page, with the number and date still readable |
| Avatars | Break a GitHub avatar URL and view a GitLab row | The owner initial or GitLab mark fits inside the same fixed-size avatar slot |
| Without JavaScript | Disable JavaScript and open either language | The full list and links remain available |
