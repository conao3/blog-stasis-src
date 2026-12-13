import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { buildSnapshot, debbugsDoneBy, itemKey, main, validDate, validateConsulted, validateItem } from "./update-contributions.mjs";

const config = { username: "contributor", gitlabHosts: [], excludeOwners: [], excludeUrls: [], featured: [] };
const records = { emacs: [], clojure: [], trackers: [], commits: [], consulted: [], historical: [], judgments: {} };
const local = { excludeOwners: ["private-owner"], excludeUrls: [] };
const today = "2026-12-03";

function patch(number, state = "closed", changes = {}) {
  const url = `https://github.com/Example/project/pull/${number}`;
  return { id: itemKey(url), kind: "patch", source: "github", host: "github.com", repo_host: "github.com",
    repo: "Example/project", number, ref: `#${number}`, title: `Patch ${number}`, url, state,
    created_at: "2026-11-24T00:00:00Z", merged_at: state === "merged" ? "2026-11-26T00:00:00Z" : null,
    closed_at: state === "open" ? null : "2026-11-26T00:00:00Z",
    avatar: "https://github.com/Example.png?size=80", resolution: null, ...changes };
}

function emacs(number) {
  return { kind: "patch", host: "debbugs.gnu.org", repo: "emacs-mirror/emacs", ref: `bug#${number}`,
    url: `https://debbugs.gnu.org/cgi/bugreport.cgi?bug=${number}`, title: `Patch for bug ${number}`,
    state: "open", date: "2026-11-25", confirmed: false };
}

const commit = {
  kind: "patch", host: "github.com", repo: "Example/project", ref: "abcdef0123",
  url: "https://github.com/example/Project/commit/abcdef0123456789abcdef0123456789abcdef01",
  title: "Optimize the WebAssembly encoder", state: "merged", date: today, confirmed: true,
  evidence_url: "https://github.com/Example/project#%E8%B2%A2%E7%8C%AE",
  evidence_label: "README",
};

test("exclusions fail closed before a snapshot write", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "contributions-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const snapshot = join(dir, "data.json");
  const exclusions = join(dir, "exclusions.json");
  writeFileSync(snapshot, "previous snapshot\n");
  for (const [args, env] of [
    [[], {}], [["--exclude-file", exclusions], {}], [[], { CONTRIBUTIONS_EXCLUDE_FILE: exclusions }],
  ]) {
    await assert.rejects(main(args, env, pathToFileURL(snapshot)), /exclusion/);
    assert.equal(readFileSync(snapshot, "utf8"), "previous snapshot\n");
  }
  for (const input of ["{", '{"unexpected":[]}', '{"excludeOwners":"private-owner"}', '{"excludeUrls":[123]}']) {
    writeFileSync(exclusions, input);
    await assert.rejects(main(["--exclude-file", exclusions], {}, pathToFileURL(snapshot)), /exclusion file/);
    assert.equal(readFileSync(snapshot, "utf8"), "previous snapshot\n");
  }
});

test("requires a real calendar date", () => {
  assert.equal(validDate("2024-02-29"), true);
  for (const date of ["2026-02-29", "2026-11-31", "2026-13-01", "2026-1-01", "2026-01-01T00:00:00Z"]) {
    assert.equal(validDate(date), false, date);
  }
});

test("stable snapshot order with mixed sources, state collisions and a fixed clock", () => {
  const fetched = [patch(1, "merged"), patch(1, "open"), patch(2), patch(3, "open")];
  const manual = { ...records, emacs: [emacs(82327), emacs(82330)] };
  const featured = [{ url: "https://GITHUB.COM/example/PROJECT/pull/1/?from=portfolio#summary", en: "Patch", ja: "パッチ" }];
  const first = buildSnapshot({ ...config, featured }, manual, local, fetched, [], today);
  const second = buildSnapshot({ ...config, featured }, { ...manual, emacs: manual.emacs.toReversed() },
    local, fetched.toReversed(), [], today);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(first.snapshot.items.length, 5);
  assert.equal(first.snapshot.items.find((row) => row.id === fetched[0].id).state, "merged");
  assert.equal(first.snapshot.updated_at, today);
});

test("Debbugs keys preserve each bug number", () => {
  const one = itemKey(emacs(82327).url);
  const two = itemKey(emacs(82330).url);
  assert.match(one, /\?bug=82327$/);
  assert.match(two, /\?bug=82330$/);
  assert.notEqual(one, two);
});

test("Debbugs status reports the closer of a closed bug", () => {
  const closed = `<p><strong>Done:</strong> Example Maintainer
    &lt;<a href="mailto:maintainer@example.org">maintainer@example.org</a>&gt;</p>`;
  const open = "<p><strong>Severity:</strong> normal</p><pre>Done: quoted message text</pre>";
  assert.equal(debbugsDoneBy(closed), "Example Maintainer");
  assert.equal(debbugsDoneBy(open), null);
});

test("GitHub commit keys normalize case, trailing slash, query and fragment", () => {
  const canonical = commit.url.toLowerCase();
  assert.equal(itemKey(commit.url), canonical);
  assert.equal(itemKey(`${commit.url.toUpperCase()}/?diff=split#readme`), canonical);
  assert.throws(() => itemKey(commit.url.slice(0, -1)), /Invalid contribution URL/);
});

test("direct commits are ordered with other patches and resolve as featured contributions", () => {
  const older = { ...commit, url: commit.url.replace(/1$/, "2"), date: "2026-11-20" };
  delete older.evidence_url;
  delete older.evidence_label;
  const featured = [{ url: `${commit.url.toUpperCase()}/?diff=split`, en: "Optimize", ja: "最適化" }];
  const fetched = [patch(1, "merged")];
  const first = buildSnapshot({ ...config, featured }, { ...records, commits: [older, commit] },
    local, fetched, [], today);
  const second = buildSnapshot({ ...config, featured }, { ...records, commits: [commit, older] },
    local, fetched, [], today);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.deepEqual(first.snapshot.items.map(({ id }) => id), [itemKey(commit.url), fetched[0].id, itemKey(older.url)]);
  const [item, , olderItem] = first.snapshot.items;
  assert.deepEqual(item, {
    id: itemKey(commit.url), kind: "patch", source: "github", host: "github.com",
    repo_host: "github.com", repo: commit.repo, number: null, ref: commit.ref,
    title: commit.title, url: commit.url, state: "merged", date: today,
    created_at: null, merged_at: null, closed_at: null, avatar: "https://github.com/Example.png?size=80",
    resolution: null, confirmed: true, commit_urls: [], evidence_url: commit.evidence_url,
    evidence_label: "README", comment_url: null, consulted: false, unavailable: false,
  });
  assert.equal(olderItem.evidence_url, null);
  const manual = { ...records, commits: [commit] };
  const byUrl = buildSnapshot(config, manual, { excludeUrls: [featured[0].url] }, [], [], today);
  assert.deepEqual(byUrl.snapshot.items, []);
  const byOwner = buildSnapshot({ ...config, username: "example" }, manual, local, [], [], today);
  assert.deepEqual(byOwner.snapshot.items, []);
});

test("rejects invalid direct commit records and duplicate commit keys", () => {
  const build = (commits) => buildSnapshot(config, { ...records, commits }, local, [], [], today);
  const { commits, ...missingCommits } = records;
  assert.throws(() => buildSnapshot(config, missingCommits, local, [], [], today), /records/);
  assert.throws(() => build(null), /commits/);
  for (const changes of [
    { url: commit.url.slice(0, -1) },
    { url: commit.url.replace(/commit\/(.+)$/, (_, sha) => `commit/${sha.toUpperCase()}`) },
    { url: `${commit.url}?diff=split` },
    { repo: "other/project" },
    { ref: "1234567" },
    { ref: commit.ref.slice(0, 6) },
    { ref: `${commit.ref}4` },
    { state: "open" },
    { kind: "issue" },
    { host: "gitlab.com" },
    { confirmed: false },
    { title: " " },
    { date: "2026-02-29" },
  ]) {
    assert.throws(() => build([{ ...commit, ...changes }]), /commit record/);
  }
  for (const evidence_url of [
    "https://example.com/Example/project#readme",
    "https://github.com/Example/project#",
    "https://github.com/Example/project?x=y#readme",
    "https://github.com/Example/project#readme?x=y",
    "https://github.com/Example/project#bad anchor",
    "https://github.com/Example/project#bad%0Aanchor",
    "https://github.com/Example/project#readme%3Fx=y",
  ]) {
    assert.throws(() => build([{ ...commit, evidence_url }]), /commit evidence/);
  }
  const { evidence_label, ...missingLabel } = commit;
  const { evidence_url, ...missingUrl } = commit;
  assert.throws(() => build([missingLabel]), /commit evidence/);
  assert.throws(() => build([missingUrl]), /commit evidence/);
  assert.throws(() => build([commit, { ...commit, url: commit.url.toLowerCase() }]), /duplicate key/);
  assert.equal(build([{ ...commit, ref: commit.ref.slice(0, 7) }]).snapshot.items.length, 1);
});

test("supports multiple commit URLs on Emacs patches and direct commit records", () => {
  const emacsOne = "https://github.com/emacs-mirror/emacs/commit/1111111111111111111111111111111111111111";
  const emacsTwo = "https://github.com/emacs-mirror/emacs/commit/2222222222222222222222222222222222222222";
  const single = { ...emacs(56342), state: "merged", confirmed: true, commit_url: emacsOne };
  const multi = { ...emacs(82330), state: "merged", confirmed: true, commit_urls: [emacsOne, emacsTwo] };
  const extraCommitUrl = commit.url.replace(/1$/, "2");
  const multiDirect = { ...commit, commit_urls: [extraCommitUrl] };

  const result = buildSnapshot(config, { ...records, emacs: [single, multi], commits: [multiDirect] },
    local, [], [], today);
  const byId = new Map(result.snapshot.items.map((row) => [row.id, row]));
  assert.deepEqual(byId.get(itemKey(single.url)).commit_urls, [emacsOne]);
  assert.equal(byId.get(itemKey(single.url)).avatar, "https://github.com/emacs-mirror.png?size=80");
  assert.deepEqual(byId.get(itemKey(multi.url)).commit_urls, [emacsOne, emacsTwo]);
  assert.deepEqual(byId.get(itemKey(multiDirect.url)).commit_urls, [extraCommitUrl]);

  assert.throws(() => buildSnapshot(config, {
    ...records, emacs: [{ ...single, commit_urls: [emacsTwo] }],
  }, local, [], [], today), /Emacs record/);
  assert.throws(() => buildSnapshot(config, {
    ...records, emacs: [{ ...multi, commit_urls: [] }],
  }, local, [], [], today), /merged Emacs patch/);
  assert.throws(() => buildSnapshot(config, {
    ...records, emacs: [{ ...multi, commit_urls: [emacsOne, emacsOne] }],
  }, local, [], [], today), /duplicate commit/);
  assert.throws(() => buildSnapshot(config, {
    ...records, emacs: [{ ...multi, commit_urls: [extraCommitUrl] }],
  }, local, [], [], today), /merged Emacs patch/);
  assert.throws(() => buildSnapshot(config, {
    ...records, emacs: [{ ...emacs(1), commit_urls: [emacsOne] }],
  }, local, [], [], today), /open Emacs record/);
  assert.throws(() => buildSnapshot(config, {
    ...records, commits: [{ ...commit, commit_urls: [] }],
  }, local, [], [], today), /commit record/);
  assert.throws(() => buildSnapshot(config, {
    ...records, commits: [{ ...commit, commit_urls: [commit.url] }],
  }, local, [], [], today), /duplicate key/);
  assert.throws(() => buildSnapshot(config, {
    ...records, commits: [{ ...commit, commit_urls: [emacsOne] }],
  }, local, [], [], today), /commit record/);
  assert.throws(() => buildSnapshot(config, {
    ...records, commits: [multiDirect, { ...commit, url: extraCommitUrl }],
  }, local, [], [], today), /duplicate key/);
});

test("closure judgments match the latest UTC close date while keeping first activity date for ordering", () => {
  const original = patch(1);
  const judgment = { confirmed: true, closed_at: "2026-11-26", resolution: "effectively_merged" };
  const manual = { ...records, judgments: { [original.id]: judgment } };
  const adopted = buildSnapshot(config, manual, local, [original], [], today).snapshot.items[0];
  assert.equal(adopted.state, "merged");
  assert.equal(adopted.date, "2026-11-24");
  assert.equal(adopted.closed_at, original.closed_at);

  const merged = patch(2, "merged", { created_at: "2020-05-01T00:00:00Z", merged_at: "2026-11-30T00:00:00Z" });
  const closed = patch(3, "closed", { created_at: "2021-06-02T00:00:00Z", closed_at: "2026-01-03T00:00:00Z" });
  const ordered = buildSnapshot(config, manual, local, [original, merged, closed], [], today).snapshot.items;
  assert.deepEqual(ordered.map((row) => [row.number, row.date]), [[1, "2026-11-24"], [3, "2021-06-02"], [2, "2020-05-01"]]);

  const reopened = patch(1, "closed", { closed_at: "2026-11-26T23:30:00-05:00" });
  const result = buildSnapshot(config, manual, local, [reopened], [], today);
  assert.equal(result.snapshot.items[0].state, "closed");
  assert.equal(result.snapshot.items[0].resolution, "unverified");
  assert.equal(result.snapshot.items[0].confirmed, false);
  assert.deepEqual(result.changedClosures, [original.id]);
  assert.deepEqual(result.orphaned, []);
});

test("forbidden text fails in both curated and fetched fields", () => {
  for (const title of ["see mail.google.com for details", "read .claude-dev/sent/report.md", "revisit Private-Owner/project"]) {
    assert.throws(() => buildSnapshot(config, { ...records, emacs: [{ ...emacs(1), title }] },
      local, [], [], today), /excluded material/);
    assert.throws(() => buildSnapshot(config, records, local, [patch(1, "open", { title })], [], today), /excluded material/);
  }
  assert.throws(() => buildSnapshot(config, { ...records, emacs: [{ ...emacs(1), note: "free text" }] },
    local, [], [], today), /Emacs record/);
});

test("repository exclusions are applied before snapshot diagnostics", () => {
  const url = "https://github.com/Private-Owner/project/pull/1";
  const excluded = patch(1, "closed", { id: itemKey(url), url, repo: "Private-Owner/project" });
  const result = buildSnapshot(config, records, local, [excluded], [], today);
  assert.deepEqual(result.snapshot.items, []);
  assert.deepEqual(result.unverified, []);
  assert.deepEqual(result.orphaned, []);
});

test("public account name is allowed in external titles while other excluded owners fail", () => {
  const selfMention = patch(1, "open", { title: "add contributor copyright notice" });
  const result = buildSnapshot(config, records, local, [selfMention], [], today);
  assert.equal(result.snapshot.items[0].title, "add contributor copyright notice");
  const leaked = patch(2, "open", { title: "mention private-owner in title" });
  assert.throws(() => buildSnapshot(config, records, local, [leaked], [], today), /excluded material/);
});

test("rejects mismatched kind, state and resolution and rejects a non-merged featured item", () => {
  const original = buildSnapshot(config, records, local, [patch(1, "merged")], [], today).snapshot.items[0];
  assert.throws(() => validateItem({ ...original, kind: "issue" }), /snapshot item/);
  assert.throws(() => validateItem({ ...original, state: "closed", resolution: "effectively_merged" }), /snapshot item/);
  assert.throws(() => buildSnapshot(config, { ...records, emacs: [{ ...emacs(1), state: "merged", kind: "issue" }] },
    local, [], [], today), /Emacs record/);
  const open = patch(2, "open");
  const featured = [{ url: open.url, en: "Patch", ja: "パッチ" }];
  assert.throws(() => buildSnapshot({ ...config, featured }, records, local, [open], [], today), /featured patch/);
});

test("consultations require public GitHub issues and reject authored collisions", () => {
  const record = { url: "https://github.com/Example/project/issues/1", date: "2026-11-20" };
  const repo = { private: false, full_name: "example/project" };
  const issue = { html_url: record.url, title: "Issue", state: "open", created_at: "2026-11-19T00:00:00Z" };
  assert.throws(() => validateConsulted(record, repo, { ...issue, pull_request: {} }), /consulted public issue/);
  assert.throws(() => validateConsulted(record, { ...repo, private: true }, issue), /consulted public issue/);
  assert.throws(() => validateConsulted(record, repo, { ...issue, html_url: record.url.replace(/1$/, "2") }), /consulted public issue/);
  const consulted = validateConsulted(record, repo, issue);
  assert.equal(consulted.date, record.date);
  const closedConsulted = validateConsulted(record, repo, { ...issue, state: "closed", closed_at: "2026-12-01T00:00:00Z" });
  assert.equal(closedConsulted.date, record.date);
  assert.throws(() => buildSnapshot(config, { ...records, consulted: [record] }, local, [consulted], [consulted], today),
    /unexpected or duplicate/);
});

test("Clojure records and GitLab issues normalize URLs and validate JIRA links", () => {
  const askOpen = {
    kind: "issue", host: "ask.clojure.org", repo: "clojure/clojure", ref: "#15302",
    url: "https://ask.clojure.org/index.php/15302/reduce-dropped-vector-never-terminates-with-65505-elements",
    title: "reduce on a dropped vector-of never terminates", state: "open", date: "2026-11-24",
    confirmed: false, evidence_url: "https://clojure.atlassian.net/browse/CLJ-2994", evidence_label: "CLJ-2994",
  };
  const askClosed = {
    kind: "issue", host: "ask.clojure.org", repo: "clojure/clojure", ref: "#15303",
    url: "https://ask.clojure.org/index.php/15303/persistent-dissoc-from-hash-collision-another-unreachable",
    title: "Persistent dissoc from a hash collision node", state: "closed", date: "2026-11-24",
    confirmed: true, resolution: "closed",
    evidence_url: "https://clojure.atlassian.net/browse/CLJ-2995", evidence_label: "CLJ-2995",
  };
  const jiraOpen = {
    kind: "issue", host: "clojure.atlassian.net", repo: "clojure/clojure", ref: "CLJ-2996",
    url: "https://clojure.atlassian.net/browse/CLJ-2996",
    title: "vector-of - throws when used with reduce-kv", state: "open", date: "2026-11-25",
    confirmed: false,
  };
  const gitlabIssue = {
    id: itemKey("https://gitlab.com/oer/org-re-reveal/-/work_items/48"),
    kind: "issue", source: "gitlab", host: "gitlab.com", repo_host: "gitlab.com",
    repo: "oer/org-re-reveal", number: 48, ref: "#48", title: "Modify MELPA recipe",
    url: "https://gitlab.com/oer/org-re-reveal/-/work_items/48", state: "closed",
    created_at: "2020-08-22T11:46:47Z", merged_at: null, closed_at: "2020-08-24T06:28:41Z",
    avatar: null, resolution: null,
  };
  assert.equal(itemKey(askOpen.url), "https://ask.clojure.org/index.php/15302");
  assert.equal(itemKey("https://ask.clojure.org/index.php/15302/different-slug"), itemKey(askOpen.url));
  assert.equal(itemKey(jiraOpen.url), "https://clojure.atlassian.net/browse/CLJ-2996");
  assert.equal(itemKey("https://gitlab.com/oer/org-re-reveal/-/work_items/48"),
    "https://gitlab.com/oer/org-re-reveal/-/issues/48");
  const result = buildSnapshot(config, { ...records, clojure: [askOpen, askClosed, jiraOpen] },
    local, [gitlabIssue], [], today);
  assert.equal(result.snapshot.items.length, 4);
  assert.equal(result.snapshot.items[0].source, "clojure");
  assert.equal(result.snapshot.items[0].ref, "CLJ-2996");
  assert.equal(result.snapshot.items[0].avatar, "https://github.com/clojure.png?size=80");
  assert.equal(result.snapshot.items[3].source, "gitlab");
  assert.equal(result.snapshot.items[3].kind, "issue");
  assert.throws(() => buildSnapshot(config, { ...records, clojure: [{ ...askOpen, kind: "patch" }] },
    local, [], [], today), /Clojure record/);
  assert.throws(() => buildSnapshot(config, { ...records, clojure: [{ ...jiraOpen, ref: "CLJ-9999" }] },
    local, [], [], today), /Clojure record/);
  assert.throws(() => buildSnapshot(config, { ...records, clojure: [{ ...askOpen, evidence_url: "https://example.com/1" }] },
    local, [], [], today), /Clojure evidence/);
});

test("tracker records normalize Bugzilla and Chromium URLs and validate states", () => {
  const mozilla = {
    kind: "patch", host: "bugzilla.mozilla.org", repo: "mozilla-firefox/firefox", ref: "bug#2104485",
    url: "https://bugzilla.mozilla.org/show_bug.cgi?id=2104485",
    title: "Temporal: keep the reference year in range", state: "open", date: "2026-12-11", confirmed: false,
    evidence_url: "https://bugzilla.mozilla.org/attachment.cgi?id=9703528", evidence_label: "Patch",
  };
  const webkit = {
    kind: "issue", host: "bugs.webkit.org", repo: "WebKit/WebKit", ref: "bug#335642",
    url: "https://bugs.webkit.org/show_bug.cgi?id=335642",
    title: "[JSC][Temporal] Duration overflow", state: "open", date: "2026-12-11", confirmed: false,
  };
  const chromium = {
    kind: "issue", host: "issues.chromium.org", repo: "chromium/chromium", ref: "issue#595873311",
    url: "https://issues.chromium.org/issues/595873311",
    title: "Temporal.Now before 1970", state: "open", date: "2026-12-11", confirmed: false,
  };
  const commitOne = "https://github.com/mozilla-firefox/firefox/commit/1111111111111111111111111111111111111111";
  const commitTwo = "https://github.com/mozilla-firefox/firefox/commit/2222222222222222222222222222222222222222";
  const merged = { ...mozilla, ref: "bug#2104486", url: "https://bugzilla.mozilla.org/show_bug.cgi?id=2104486",
    state: "merged", confirmed: true, commit_url: commitOne };
  const mergedMulti = { ...webkit, kind: "patch", ref: "bug#335643", url: "https://bugs.webkit.org/show_bug.cgi?id=335643",
    repo: "mozilla-firefox/firefox", state: "merged", confirmed: true, commit_urls: [commitOne, commitTwo] };
  const closedIssue = { ...chromium, ref: "issue#1", url: "https://issues.chromium.org/issues/1",
    state: "closed", confirmed: true, resolution: "not_planned" };

  assert.equal(itemKey("https://BUGZILLA.mozilla.org/show_bug.cgi?id=2104485&format=multiple#c1"), mozilla.url);
  assert.equal(itemKey("https://bugs.webkit.org/show_bug.cgi?id=335642#c3"), webkit.url);
  assert.equal(itemKey("https://issues.chromium.org/issues/595873311/"), chromium.url);
  for (const url of ["https://bugzilla.mozilla.org/show_bug.cgi?id=0", "https://bugs.webkit.org/show_bug.cgi",
    "https://issues.chromium.org/issues/abc"]) {
    assert.throws(() => itemKey(url), /Invalid contribution URL/);
  }

  const result = buildSnapshot(config, { ...records, trackers: [mozilla, webkit, chromium, merged, mergedMulti, closedIssue] },
    local, [], [], today);
  const byId = new Map(result.snapshot.items.map((row) => [row.id, row]));
  assert.equal(result.snapshot.items.length, 6);
  const mozillaItem = byId.get(mozilla.url);
  assert.equal(mozillaItem.source, "tracker");
  assert.equal(mozillaItem.repo_host, "github.com");
  assert.equal(mozillaItem.number, 2104485);
  assert.equal(mozillaItem.avatar, "https://github.com/mozilla-firefox.png?size=80");
  assert.equal(mozillaItem.evidence_url, mozilla.evidence_url);
  assert.deepEqual(mozillaItem.commit_urls, []);
  assert.equal(byId.get(webkit.url).avatar, "https://github.com/WebKit.png?size=80");
  assert.equal(byId.get(chromium.url).ref, "issue#595873311");
  assert.deepEqual(byId.get(merged.url).commit_urls, [commitOne]);
  assert.deepEqual(byId.get(mergedMulti.url).commit_urls, [commitOne, commitTwo]);
  assert.equal(byId.get(closedIssue.url).resolution, "not_planned");
  const featured = [{ url: merged.url, en: "Patch", ja: "パッチ" }];
  assert.equal(buildSnapshot({ ...config, featured }, { ...records, trackers: [merged] }, local, [], [], today)
    .snapshot.items.length, 1);

  const build = (trackers) => buildSnapshot(config, { ...records, trackers }, local, [], [], today);
  const { trackers, ...missingTrackers } = records;
  assert.throws(() => buildSnapshot(config, missingTrackers, local, [], [], today), /records/);
  for (const changes of [
    { host: "bugs.webkit.org" },
    { host: "bugzilla.example.org" },
    { ref: "bug#1" },
    { ref: "#2104485" },
    { url: "https://bugzilla.mozilla.org/show_bug.cgi?bug=2104485" },
    { repo: "firefox" },
    { title: " " },
    { date: "2026-02-30" },
    { kind: "pull" },
    { note: "free text" },
  ]) {
    assert.throws(() => build([{ ...mozilla, ...changes }]), /tracker record/);
  }
  assert.throws(() => build([{ ...mozilla, confirmed: true }]), /open tracker record/);
  assert.throws(() => build([{ ...mozilla, commit_url: commitOne }]), /open tracker record/);
  assert.throws(() => build([{ ...merged, kind: "issue" }]), /tracker record/);
  assert.throws(() => build([{ ...merged, confirmed: false }]), /merged tracker patch/);
  assert.throws(() => build([{ ...merged, commit_url: commitOne.replace("mozilla-firefox", "other") }]), /merged tracker patch/);
  assert.throws(() => build([{ ...merged, commit_urls: [commitTwo] }]), /tracker record/);
  assert.throws(() => build([{ ...mergedMulti, commit_urls: [commitOne, commitOne] }]), /duplicate commit/);
  assert.throws(() => build([{ ...mergedMulti, commit_urls: [] }]), /merged tracker patch/);
  const { commit_url, ...uncommitted } = merged;
  assert.throws(() => build([uncommitted]), /merged tracker patch/);
  assert.throws(() => build([{ ...closedIssue, resolution: "not_adopted" }]), /tracker record/);
  assert.throws(() => build([{ ...closedIssue, kind: "patch", resolution: "self_closed" }]), /closed tracker record/);
  assert.throws(() => build([{ ...mozilla, evidence_url: "https://bugzilla.mozilla.org/attachment.cgi?id=0" }]),
    /tracker evidence/);
  assert.throws(() => build([{ ...mozilla, evidence_url: "https://bugs.webkit.org/attachment.cgi?id=1" }]),
    /tracker evidence/);
  const { evidence_label, ...missingLabel } = mozilla;
  assert.throws(() => build([missingLabel]), /tracker evidence/);
  assert.throws(() => build([mozilla, { ...mozilla, url: `${mozilla.url}#c1` }]), /tracker record/);
  assert.throws(() => build([mozilla, mozilla]), /duplicate key/);
});

test("article links resolve to snapshot items with unique URLs and blog paths", () => {
  const fetched = [patch(1, "merged"), patch(2, "open")];
  const manual = { ...records, emacs: [emacs(82327)] };
  const article = { urls: [fetched[0].url, "https://debbugs.gnu.org/cgi/bugreport.cgi?bug=82327"],
    en: "/blog/2026/09b9a4", ja: "/blog/2026/82365f" };
  const build = (articles) => buildSnapshot({ ...config, articles }, manual, local, fetched, [], today);
  assert.equal(build([article]).snapshot.items.length, 3);
  assert.equal(build([]).snapshot.items.length, 3);
  assert.equal(build([{ ...article, urls: [`${fetched[1].url.toUpperCase()}/?from=blog`] }]).snapshot.items.length, 3);
  for (const changes of [
    { en: "/blog/2026/09B9A4" },
    { ja: "/blog/2026/82365" },
    { en: "https://s.conao3.com/blog/2026/09b9a4" },
    { ja: "/article/temporal" },
    { urls: [] },
    { urls: "https://github.com/Example/project/pull/1" },
    { urls: [1] },
    { extra: true },
  ]) {
    assert.throws(() => build([{ ...article, ...changes }]), /article entry/);
  }
  const { ja, ...missingJa } = article;
  assert.throws(() => build([missingJa]), /article entry/);
  assert.throws(() => build([{ ...article, urls: ["https://github.com/Example/project/pull/3"] }]), /unresolved URL/);
  assert.throws(() => build([{ ...article, urls: [fetched[0].url, `${fetched[0].url}/`] }]), /duplicate URL/);
  assert.throws(() => build([article, { ...article, urls: [fetched[0].url] }]), /duplicate URL/);
  assert.throws(() => buildSnapshot({ ...config, articles: {} }, manual, local, fetched, [], today), /config/);
});
