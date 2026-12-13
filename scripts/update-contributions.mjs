import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const dataFile = new URL("../resources/contributions/data.json", import.meta.url);
const avatarAssets = new URL("../resources/public/assets/avatars/", import.meta.url);
const githubApi = "https://api.github.com";
const allowedGitlabHosts = new Set(["gitlab.com", "gitlab.gnome.org"]);
const pageSize = 100;
const searchLimit = 1000;
const attempts = 6;
const seconds = (date) => Date.parse(date) / 1000;
const timestamp = (value) => new Date(value * 1000).toISOString().replace(".000Z", "Z");
const endOfDay = (date) => seconds(date) + 86_399;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function requestParams(endpoint, params) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  return url;
}

function retryDelay(headers, attempt) {
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const wait = Number(retryAfter) * 1000;
    return Number.isFinite(wait) ? wait : Date.parse(retryAfter) - Date.now();
  }
  if (headers.get("x-ratelimit-remaining") === "0") {
    return Number(headers.get("x-ratelimit-reset")) * 1000 - Date.now() + 1000;
  }
  return 1000 * 2 ** attempt;
}

async function request(url, { token, body, accept = "application/json", timeout = 30_000 } = {}) {
  const headers = { "User-Agent": "oss-contributions/1.0", Accept: accept };
  if (url.origin === githubApi && token) headers.Authorization = `Bearer ${token}`;
  const init = { headers, redirect: "error" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.method = "POST";
    init.body = JSON.stringify(body);
  }
  for (let attempt = 0; attempt < attempts; attempt++) {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
    if (response.ok) {
      if (accept === "text/html") return { data: await response.text(), headers: response.headers };
      const data = await response.json();
      if (data?.incomplete_results !== true) return { data, headers: response.headers };
      if (attempt === attempts - 1) throw new Error(`${url.host}: incomplete search results`);
    } else {
      await response.body?.cancel();
      if (![403, 429].includes(response.status) || attempt === attempts - 1) {
        throw new Error(`${url.host}: HTTP ${response.status}`);
      }
    }
    const wait = Math.max(1000 * 2 ** attempt, retryDelay(response.headers, attempt) || 0);
    if (wait > 60_000) throw new Error(`${url.host}: rate limit resets in ${Math.ceil(wait / 1000)} s`);
    await delay(wait);
  }
}

function searchQualifier(field, { first, last, unboundedFirst, unboundedLast }) {
  if (unboundedFirst) return `${field}:<=${timestamp(last)}`;
  if (unboundedLast) return `${field}:>=${timestamp(first)}`;
  return `${field}:${timestamp(first)}..${timestamp(last)}`;
}

async function githubSearch(query, token, qualifier, window) {
  const q = qualifier ? `${query} ${qualifier}` : query;
  const fetchPage = async (page) => {
    const url = requestParams(`${githubApi}/search/issues`, { q, per_page: pageSize, page, sort: "created", order: "asc" });
    const { data } = await request(url, { token });
    if (data?.incomplete_results !== false || !Number.isInteger(data.total_count) || !Array.isArray(data.items)) {
      throw new Error("api.github.com: invalid search response");
    }
    return data;
  };
  const { total_count: total, items } = await fetchPage(1);
  if (total > searchLimit) {
    const { field, first, last, unboundedFirst, unboundedLast } = window;
    if (first >= last) throw new Error(`api.github.com: over ${searchLimit} results in a single search interval`);
    const middle = Math.floor((first + last) / 2);
    const left = { field, first, last: middle, unboundedFirst };
    const right = { field, first: middle + 1, last, unboundedLast };
    const split = [
      ...await githubSearch(query, token, searchQualifier(field, left), left),
      ...await githubSearch(query, token, searchQualifier(field, right), right),
    ];
    if (split.length !== total) throw new Error("api.github.com: result count changed across search windows");
    return split;
  }

  for (let page = 2; page <= Math.ceil(total / pageSize); page++) {
    const next = await fetchPage(page);
    if (next.total_count !== total) throw new Error("api.github.com: result count changed during pagination");
    items.push(...next.items);
  }
  if (items.length !== total || new Set(items.map((item) => item.html_url)).size !== total) {
    throw new Error("api.github.com: incomplete pagination");
  }
  return items;
}

const githubItem = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(pull|issues)\/([1-9]\d*)$/i;
const githubCommit = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/commit\/([0-9a-f]{40})$/;
const gitlabMrItem = /^https:\/\/(gitlab\.(?:com|gnome\.org))\/([\w.-]+(?:\/[\w.-]+)+)\/-\/merge_requests\/([1-9]\d*)$/;
const gitlabIssueItem = /^https:\/\/(gitlab\.(?:com|gnome\.org))\/([\w.-]+(?:\/[\w.-]+)+)\/-\/(?:issues|work_items)\/([1-9]\d*)$/;
const debbugsItem = /^https:\/\/debbugs\.gnu\.org\/cgi\/bugreport\.cgi\?bug=([1-9]\d*)$/;
const listsItem = /^https:\/\/lists\.gnu\.org\/archive\/html\/emacs-devel\/\d{4}-(?:0[1-9]|1[0-2])\/msg\d+\.html$/;
const askClojureItem = /^https:\/\/ask\.clojure\.org\/index\.php\/([1-9]\d*)(?:\/[\w-]+)?$/;
const clojureJiraItem = /^https:\/\/clojure\.atlassian\.net\/browse\/CLJ-([1-9]\d*)$/;
const trackerItems = {
  "bugzilla.mozilla.org": { pattern: /^https:\/\/bugzilla\.mozilla\.org\/show_bug\.cgi\?id=([1-9]\d*)$/, ref: "bug#" },
  "bugs.webkit.org": { pattern: /^https:\/\/bugs\.webkit\.org\/show_bug\.cgi\?id=([1-9]\d*)$/, ref: "bug#" },
  "issues.chromium.org": { pattern: /^https:\/\/issues\.chromium\.org\/issues\/([1-9]\d*)$/, ref: "issue#" },
};
const blogPath = /^\/blog\/\d{4}\/[0-9a-f]{6}$/;
const evidence = /^https:\/\/(?:github\.com\/[\w.-]+\/[\w.-]+\/(?:commit\/[0-9a-f]{7,40}|(?:pull|issues)\/[1-9]\d*)|gitlab\.(?:com|gnome\.org)\/[\w.-]+(?:\/[\w.-]+)+\/-\/(?:merge_requests\/[1-9]\d*|commit\/[0-9a-f]{7,40})|clojure\.atlassian\.net\/browse\/CLJ-[1-9]\d*|bugzilla\.mozilla\.org\/attachment\.cgi\?id=[1-9]\d*)$/;
const githubReadme = /^https:\/\/github\.com\/(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}#)[\w.-]+#([^\s\p{Cc}?#\\]+)$/u;
const emacsCommit = /^https:\/\/github\.com\/emacs-mirror\/emacs\/commit\/[0-9a-f]{40}$/;

export function itemKey(value) {
  const url = new URL(value);
  const path = url.pathname.replace(/\/+$/, "");
  const key = url.origin + path;
  if (url.username || url.password) throw new Error("Invalid contribution URL");
  if (githubItem.test(key) || githubCommit.test(key.toLowerCase())) return key.toLowerCase();
  if (gitlabMrItem.test(key) || listsItem.test(key) || clojureJiraItem.test(key)) return key;
  const gitlabIssue = gitlabIssueItem.exec(key);
  if (gitlabIssue) return `https://${gitlabIssue[1]}/${gitlabIssue[2]}/-/issues/${gitlabIssue[3]}`;
  const askClojure = askClojureItem.exec(key);
  if (askClojure) return `https://ask.clojure.org/index.php/${askClojure[1]}`;
  if (debbugsItem.test(key + url.search)) return key + url.search;
  const bug = /^https:\/\/(bugzilla\.mozilla\.org|bugs\.webkit\.org)\/show_bug\.cgi$/.exec(key);
  const id = url.searchParams.get("id");
  if (bug && /^[1-9]\d*$/.test(id ?? "")) return `${key}?id=${id}`;
  if (/^https:\/\/issues\.chromium\.org\/issues\/[1-9]\d*$/.test(key)) return key;
  throw new Error("Invalid contribution URL");
}

export const repoItemKey = (repoHost, repo, kind, number) => `${repoHost}/${repo.toLowerCase()}/${kind}#${number}`;

function contribution(host, kind, state, item) {
  const github = host === "github.com";
  const url = (github ? item.html_url : (item.web_url ?? item.webUrl)).replace(/\/+$/, "");
  const key = itemKey(url);
  const match = github ? url.match(githubItem) : url.match(kind === "patch" ? gitlabMrItem : gitlabIssueItem);
  if (!match || (github ? match[2] !== (kind === "patch" ? "pull" : "issues") : match[1] !== host)) {
    throw new Error(`${host}: invalid contribution`);
  }
  const repo = github ? match[1] : match[2];
  const number = Number(match[3]);
  return {
    id: key, kind, source: github ? "github" : "gitlab", host, repo_host: host, repo, number,
    ref: `${!github && kind === "patch" ? "!" : "#"}${number}`, title: item.title, url, state,
    created_at: item.created_at ?? item.createdAt,
    merged_at: (github ? item.pull_request?.merged_at : item.merged_at) ?? null,
    closed_at: item.closed_at ?? item.closedAt ?? null,
    avatar: github ? `https://github.com/${repo.split("/")[0]}.png?size=80` : null,
    resolution: kind === "issue" && state === "closed" && ["completed", "not_planned"].includes(item.state_reason)
      ? item.state_reason : null,
  };
}

export async function githubContributions(username, token, year) {
  const qualifiers = `is:public author:${username} -user:${username}`;
  const first = seconds("1970-01-01");
  const last = endOfDay(`${year}-12-31`);
  const result = [];
  for (const [kind, state, filter, field] of [
    ["patch", "merged", "is:pr is:merged", "merged"],
    ["patch", "closed", "is:pr is:closed is:unmerged", "closed"],
    ["issue", "closed", "is:issue is:closed", "closed"],
    ["patch", "open", "is:pr is:open", "created"],
    ["issue", "open", "is:issue is:open", "created"],
  ]) {
    const items = await githubSearch(`${qualifiers} ${filter}`, token, null, {
      field, first, last, unboundedFirst: true, unboundedLast: true,
    });
    if (new Set(items.map((item) => itemKey(item.html_url))).size !== items.length) {
      throw new Error("api.github.com: duplicate search results");
    }
    result.push(...items.map((item) => contribution("github.com", kind, state, item)));
  }
  return result;
}

const gitlabIssuesQuery = `query($username: String!, $after: String) {
  issues(authorUsername: $username, first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { id iid title state createdAt closedAt webUrl }
  }
}`;

export async function gitlabIssues(host, username) {
  const result = [];
  const seen = new Set();
  let after = null;
  while (true) {
    const { data } = await request(new URL(`https://${host}/api/graphql`), {
      body: { query: gitlabIssuesQuery, variables: { username, after } },
    });
    const issues = data?.data?.issues;
    if (data?.errors?.length || !Array.isArray(issues?.nodes)) {
      throw new Error(`${host}: invalid issue response`);
    }
    for (const item of issues.nodes) {
      if (!nonempty(item?.id) || seen.has(item.id)) throw new Error(`${host}: invalid issue pagination`);
      seen.add(item.id);
      if (["opened", "closed"].includes(item.state)) {
        result.push(contribution(host, "issue", item.state === "opened" ? "open" : "closed", item));
      }
    }
    if (!issues.pageInfo?.hasNextPage) break;
    const next = issues.pageInfo.endCursor;
    if (!nonempty(next) || next === after) throw new Error(`${host}: invalid issue cursor`);
    after = next;
  }
  return result;
}

export async function gitlabContributions(host, username) {
  const result = [];
  const seen = new Set();
  let page = 1;
  while (page) {
    const url = requestParams(`https://${host}/api/v4/merge_requests`, {
      author_username: username, scope: "all", per_page: pageSize, page,
    });
    const { data, headers } = await request(url);
    if (!Array.isArray(data)) throw new Error(`${host}: invalid merge request response`);
    for (const item of data) {
      if (!Number.isInteger(item.id) || seen.has(item.id)) throw new Error(`${host}: invalid pagination`);
      seen.add(item.id);
      if (["merged", "opened", "closed"].includes(item.state)) {
        result.push(contribution(host, "patch", item.state === "opened" ? "open" : item.state, item));
      }
    }
    const next = headers.get("x-next-page");
    if (next && Number(next) !== page + 1) throw new Error(`${host}: invalid next page`);
    page = next || (next === null && data.length === pageSize) ? page + 1 : 0;
  }
  result.push(...await gitlabIssues(host, username));
  return result;
}

const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonempty = (value) => typeof value === "string" && value.trim().length > 0;
const repoName = /^[\w.-]+\/[\w.-]+$/;
const resolutions = ["effectively_merged", "resolved_elsewhere", "consolidated", "self_closed", "not_adopted"];
const matrix = {
  "patch:merged": [null, "effectively_merged"],
  "patch:open": [null],
  "patch:closed": [...resolutions.slice(1), "unverified"],
  "issue:open": [null],
  "issue:closed": [null, "completed", "not_planned", "closed"],
};

function requireValid(condition, label) {
  if (!condition) throw new Error(`Invalid contributions ${label}`);
}

function schema(value, required, optional, label) {
  requireValid(object(value) && required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key)), label);
}

function validEvidenceUrl(url) {
  if (typeof url !== "string") return false;
  if (evidence.test(url)) return true;
  const readme = githubReadme.exec(url);
  if (!readme) return false;
  try {
    return !/[\s\p{Cc}?#\\]/u.test(decodeURIComponent(readme[1]));
  } catch {
    return false;
  }
}

function validateEvidence(row, label) {
  const hasUrl = Object.hasOwn(row, "evidence_url");
  requireValid(hasUrl === Object.hasOwn(row, "evidence_label") &&
    (!hasUrl || (validEvidenceUrl(row.evidence_url) && nonempty(row.evidence_label))), label);
}

function validateCommitUrls(urls, testUrl, label) {
  requireValid(Array.isArray(urls) && urls.length > 0 &&
    urls.every((url) => typeof url === "string" && testUrl(url)), label);
  requireValid(new Set(urls.map(itemKey)).size === urls.length, `${label} (duplicate commit)`);
}

export function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function utcDate(value) {
  requireValid(typeof value === "string" && validDate(value.slice(0, 10)) &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value)), "timestamp");
  return new Date(value).toISOString().slice(0, 10);
}

export function readExclusions(values, env) {
  const path = values["exclude-file"] ?? env.CONTRIBUTIONS_EXCLUDE_FILE;
  if (values["no-exclude-file"] && !Object.hasOwn(values, "exclude-file")) return {};
  requireValid(path && !values["no-exclude-file"], "exclusion options (supply --exclude-file or --no-exclude-file)");
  try {
    const exclusions = readJson(path);
    schema(exclusions, [], ["excludeOwners", "excludeUrls"], "exclusion file");
    exclusionSet(exclusions);
    return exclusions;
  } catch {
    throw new Error("Invalid contributions exclusion file");
  }
}

function exclusionSet(...sources) {
  const collect = (field, normalize) => new Set(sources.flatMap((source) => {
    const values = Object.hasOwn(source, field) ? source[field] : [];
    requireValid(Array.isArray(values) && values.every(nonempty), field);
    return values.map((value) => normalize(value.trim()));
  }));
  return {
    owners: collect("excludeOwners", (owner) => {
      requireValid(/^[\w.-]+(?:\/[\w.-]+)*$/.test(owner), "excludeOwners");
      return owner.toLowerCase();
    }),
    urls: collect("excludeUrls", itemKey),
  };
}

function excludes({ owners, urls }, url, repo) {
  if (url && urls.has(itemKey(url))) return true;
  const namespace = repo?.toLowerCase().split("/").slice(0, -1) ?? [];
  return namespace.some((_, index) => owners.has(namespace.slice(0, index + 1).join("/")));
}

function assertPublic(value, owners) {
  const forbidden = ["mail.google.com", ".claude-dev/", ...owners];
  function visit(value) {
    if (typeof value === "string") {
      const folded = value.toLowerCase();
      requireValid(!forbidden.some((pattern) => folded.includes(pattern)), "public text (contains excluded material)");
    } else if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (object(value)) {
      for (const [key, entry] of Object.entries(value)) {
        visit(key);
        visit(entry);
      }
    }
  }
  visit(value);
}

function validateRecords(records) {
  const arrays = ["emacs", "clojure", "trackers", "commits", "consulted", "historical"];
  schema(records, [...arrays, "judgments"], [], "records");
  for (const field of arrays) requireValid(Array.isArray(records[field]), field);
  requireValid(object(records.judgments), "judgments");

  const keys = new Set();
  function unique(key) {
    requireValid(!keys.has(key), "records (duplicate key)");
    keys.add(key);
  }

  for (const row of records.emacs) {
    schema(row, ["kind", "host", "repo", "ref", "url", "title", "state", "date", "confirmed"],
      ["commit_url", "commit_urls", "resolution"], "Emacs record");
    const bug = debbugsItem.exec(row.url);
    requireValid((row.host === "debbugs.gnu.org" && bug && row.ref === `bug#${bug[1]}` ||
      row.host === "lists.gnu.org" && listsItem.test(row.url) && row.ref === "emacs-devel") &&
      typeof row.repo === "string" && repoName.test(row.repo) && nonempty(row.title) &&
      validDate(row.date) && Boolean(matrix[`${row.kind}:${row.state}`]?.includes(row.resolution ?? null)),
    "Emacs record");
    const hasCommit = Object.hasOwn(row, "commit_url");
    const hasCommits = Object.hasOwn(row, "commit_urls");
    const hasResolution = Object.hasOwn(row, "resolution");
    requireValid(!(hasCommit && hasCommits), "Emacs record");
    if (row.state === "merged") {
      requireValid((hasCommit || hasCommits) && !hasResolution && row.confirmed === true, "merged Emacs patch");
      if (hasCommit) {
        requireValid(typeof row.commit_url === "string" && emacsCommit.test(row.commit_url), "merged Emacs patch");
      } else {
        validateCommitUrls(row.commit_urls, (url) => emacsCommit.test(url), "merged Emacs patch");
      }
    } else if (row.state === "open") {
      requireValid(!hasCommit && !hasCommits && !hasResolution && row.confirmed === false, "open Emacs record");
    } else {
      requireValid(!hasCommit && !hasCommits && row.confirmed === true &&
        row.resolution === (row.kind === "patch" ? "not_adopted" : "closed"), "closed Emacs record");
    }
    unique(itemKey(row.url));
  }
  for (const row of records.clojure) {
    schema(row, ["kind", "host", "repo", "ref", "url", "title", "state", "date", "confirmed"],
      ["resolution", "evidence_url", "evidence_label"], "Clojure record");
    const question = askClojureItem.exec(row.url);
    const jira = clojureJiraItem.exec(row.url);
    requireValid(row.kind === "issue" && (
      row.host === "ask.clojure.org" && question && row.ref === `#${question[1]}` ||
      row.host === "clojure.atlassian.net" && jira && row.ref === `CLJ-${jira[1]}`
    ) && typeof row.repo === "string" && repoName.test(row.repo) &&
      nonempty(row.title) && validDate(row.date) &&
      Boolean(matrix[`${row.kind}:${row.state}`]?.includes(row.resolution ?? null)), "Clojure record");
    const hasResolution = Object.hasOwn(row, "resolution");
    if (row.state === "open") {
      requireValid(!hasResolution && row.confirmed === false, "open Clojure record");
    } else {
      requireValid(row.confirmed === true && ["completed", "not_planned", "closed"].includes(row.resolution),
        "closed Clojure record");
    }
    validateEvidence(row, "Clojure evidence");
    unique(itemKey(row.url));
  }
  for (const row of records.trackers) {
    schema(row, ["kind", "host", "repo", "ref", "url", "title", "state", "date", "confirmed"],
      ["commit_url", "commit_urls", "resolution", "evidence_url", "evidence_label"], "tracker record");
    const tracker = Object.hasOwn(trackerItems, row.host) ? trackerItems[row.host] : null;
    const id = tracker && typeof row.url === "string" && tracker.pattern.exec(row.url);
    requireValid(id && row.ref === `${tracker.ref}${id[1]}` && typeof row.repo === "string" && repoName.test(row.repo) &&
      nonempty(row.title) && validDate(row.date) &&
      Boolean(matrix[`${row.kind}:${row.state}`]?.includes(row.resolution ?? null)), "tracker record");
    const hasCommit = Object.hasOwn(row, "commit_url");
    const hasCommits = Object.hasOwn(row, "commit_urls");
    const hasResolution = Object.hasOwn(row, "resolution");
    const repoCommit = (url) => {
      const commit = typeof url === "string" && githubCommit.exec(url);
      return Boolean(commit && commit[1].toLowerCase() === row.repo.toLowerCase());
    };
    requireValid(!(hasCommit && hasCommits), "tracker record");
    if (row.state === "merged") {
      requireValid(row.kind === "patch" && (hasCommit || hasCommits) && !hasResolution && row.confirmed === true,
        "merged tracker patch");
      if (hasCommit) {
        requireValid(repoCommit(row.commit_url), "merged tracker patch");
      } else {
        validateCommitUrls(row.commit_urls, repoCommit, "merged tracker patch");
      }
    } else if (row.state === "open") {
      requireValid(!hasCommit && !hasCommits && !hasResolution && row.confirmed === false, "open tracker record");
    } else {
      requireValid(!hasCommit && !hasCommits && row.confirmed === true && (row.kind === "patch"
        ? row.resolution === "not_adopted"
        : ["completed", "not_planned", "closed"].includes(row.resolution)), "closed tracker record");
    }
    validateEvidence(row, "tracker evidence");
    unique(itemKey(row.url));
  }
  for (const row of records.commits) {
    schema(row, ["kind", "host", "repo", "ref", "url", "title", "state", "date", "confirmed"],
      ["commit_urls", "evidence_url", "evidence_label"], "commit record");
    const commit = typeof row.url === "string" && githubCommit.exec(row.url);
    requireValid(commit && typeof row.repo === "string" && repoName.test(row.repo) &&
      commit[1].toLowerCase() === row.repo.toLowerCase() &&
      typeof row.ref === "string" && /^[0-9a-f]{7,10}$/.test(row.ref) && commit[2].startsWith(row.ref) &&
      row.kind === "patch" && row.host === "github.com" && row.state === "merged" && row.confirmed === true &&
      nonempty(row.title) && validDate(row.date), "commit record");
    validateEvidence(row, "commit evidence");
    unique(itemKey(row.url));
    if (Object.hasOwn(row, "commit_urls")) {
      validateCommitUrls(row.commit_urls, (url) => {
        const extra = githubCommit.exec(url);
        return Boolean(extra && extra[1].toLowerCase() === row.repo.toLowerCase());
      }, "commit record");
      for (const url of row.commit_urls) unique(itemKey(url));
    }
  }
  for (const row of records.consulted) {
    schema(row, ["url", "date"], ["comment_url"], "consulted record");
    requireValid(typeof row.url === "string" && githubItem.exec(row.url)?.[2] === "issues" && validDate(row.date), "consulted issue");
    const key = itemKey(row.url);
    if (Object.hasOwn(row, "comment_url")) {
      const comment = typeof row.comment_url === "string" &&
        /^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*)#issuecomment-[1-9]\d*$/.exec(row.comment_url);
      requireValid(comment && itemKey(comment[1]) === key, "consulted comment URL");
    }
    unique(key);
  }
  for (const row of records.historical) {
    schema(row, ["id", "kind", "host", "repo_host", "repo", "number", "title", "state", "date", "unavailable"], [], "historical record");
    requireValid(row.kind === "patch" && row.host === "github.com" && row.repo_host === row.host &&
      typeof row.repo === "string" && repoName.test(row.repo) && Number.isSafeInteger(row.number) && row.number > 0 &&
      row.id === `historical:github.com/${row.repo}#${row.number}` && nonempty(row.title) &&
      row.state === "merged" && validDate(row.date) && row.unavailable === true, "historical record");
    unique(repoItemKey(row.repo_host, row.repo, row.kind, row.number));
  }
  for (const [key, row] of Object.entries(records.judgments)) {
    schema(row, ["confirmed", "closed_at", "resolution"], ["evidence_url", "evidence_label"], "judgment");
    requireValid(itemKey(key) === key && (githubItem.exec(key)?.[2] === "pull" || gitlabMrItem.test(key)) &&
      row.confirmed === true && validDate(row.closed_at) && resolutions.includes(row.resolution), "judgment");
    validateEvidence(row, "judgment evidence");
    unique(key);
  }
}

export function validateConsulted(record, repo, issue) {
  const expectedRepo = githubItem.exec(record.url)?.[1];
  requireValid(expectedRepo && repo?.private === false &&
    typeof repo.full_name === "string" && repo.full_name.toLowerCase() === expectedRepo.toLowerCase() &&
    issue && !issue.pull_request && ["open", "closed"].includes(issue.state) &&
    typeof issue.html_url === "string" && itemKey(issue.html_url) === itemKey(record.url), "consulted public issue");
  return { ...contribution("github.com", "issue", issue.state, issue), consulted: true,
    comment_url: record.comment_url, date: record.date };
}

async function fetchConsulted(record, token) {
  const [, repo, , number] = githubItem.exec(record.url);
  const endpoint = `${githubApi}/repos/${repo}`;
  const { data: repository } = await request(new URL(endpoint), { token });
  const { data: issue } = await request(new URL(`${endpoint}/issues/${number}`), { token });
  return validateConsulted(record, repository, issue);
}

export function debbugsDoneBy(html) {
  const done = /<p>\s*<strong>Done:<\/strong>([\s\S]*?)<\/p>/.exec(html);
  if (!done) return null;
  const [name] = done[1].replace(/<[^>]*>/g, "").split("&lt;");
  return name.trim().replace(/\s+/g, " ");
}

function prepare(config, records, local) {
  const { username, gitlabHosts, featured, articles = [] } = config;
  requireValid(typeof username === "string" && /^[\w-]+$/.test(username) && Array.isArray(gitlabHosts) &&
    new Set(gitlabHosts).size === gitlabHosts.length && gitlabHosts.every((host) => allowedGitlabHosts.has(host)) &&
    Array.isArray(featured) && Array.isArray(articles), "config");
  const exclusions = exclusionSet(config, local, { excludeOwners: [username] });
  const textForbiddenOwners = new Set([...exclusions.owners].filter((owner) => owner !== username.toLowerCase()));
  validateRecords(records);
  assertPublic(records, textForbiddenOwners);
  assertPublic(featured, textForbiddenOwners);
  assertPublic(articles, textForbiddenOwners);
  return { exclusions, textForbiddenOwners };
}

const stateRank = { merged: 3, closed: 2, open: 1 };

const githubAvatar = /^https:\/\/github\.com\/([\w.-]+)\.png\?size=80$/i;
const localAvatar = /^\/assets\/avatars\/([a-z0-9_.-]+)\.(png|jpg|webp|gif)$/;
const avatarFile = /^([\w.-]+)\.(png|jpg|webp|gif)$/;
const avatarExtensions = ["png", "jpg", "webp", "gif"];
const avatarTypes = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const safeOwner = (owner) => /^[\w.-]+$/.test(owner) && owner !== "." && owner !== "..";

export function validAvatar(avatar) {
  if (typeof avatar !== "string") return false;
  if (avatar === "/assets/emacs.png") return true;
  const github = githubAvatar.exec(avatar);
  if (github) return safeOwner(github[1]);
  const local = localAvatar.exec(avatar);
  return Boolean(local) && safeOwner(local[1]);
}

const optionalAvatar = (avatar) => avatar === null || validAvatar(avatar);

function avatarHostAllowed(url) {
  const { protocol, hostname } = new URL(url);
  return protocol === "https:" && (hostname === "github.com" || hostname.endsWith(".githubusercontent.com"));
}

export async function fetchGithubAvatar(owner) {
  const url = new URL(`https://github.com/${owner}.png?size=80`);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const last = attempt === attempts - 1;
    let response;
    try {
      response = await fetch(url, { headers: { "User-Agent": "oss-contributions/1.0" }, redirect: "follow",
        signal: AbortSignal.timeout(30_000) });
    } catch (error) {
      if (last) throw new Error(`avatar ${owner}: ${error.message}`);
      await delay(1000 * 2 ** attempt);
      continue;
    }
    if (response.url && !avatarHostAllowed(response.url)) {
      await response.body?.cancel();
      throw new Error(`avatar ${owner}: unexpected redirect host`);
    }
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (response.status === 429 || response.status >= 500) {
      await response.body?.cancel();
      if (last) throw new Error(`avatar ${owner}: HTTP ${response.status}`);
      const retryAfter = response.headers.get("retry-after") ? retryDelay(response.headers, attempt) : 0;
      await delay(Math.min(60_000, Math.max(1000 * 2 ** attempt, retryAfter || 0)));
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`avatar ${owner}: HTTP ${response.status}`);
    }
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const ext = avatarTypes[type];
    if (!ext) {
      await response.body?.cancel();
      throw new Error(`avatar ${owner}: unsupported content type ${type || "(none)"}`);
    }
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length === 0) throw new Error(`avatar ${owner}: empty response`);
    return { ext, body };
  }
}

async function mapLimit(values, limit, task) {
  const results = new Array(values.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, values.length)) }, async () => {
    while (next < values.length) {
      const index = next++;
      results[index] = await task(values[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function syncAvatars(items, {
  avatarDir = avatarAssets, refresh = false, fetchAvatar = fetchGithubAvatar,
  ownerOverrides = new Map([["emacs-mirror", "/assets/emacs.png"]]), concurrency = 8,
} = {}) {
  const dir = avatarDir instanceof URL ? fileURLToPath(avatarDir) : avatarDir;
  mkdirSync(dir, { recursive: true });
  const existing = new Map();
  for (const name of readdirSync(dir)) {
    const match = avatarFile.exec(name);
    if (!match || !safeOwner(match[1])) continue;
    const path = `${dir.replace(/\/$/, "")}/${name}`;
    const stats = statSync(path);
    if (!stats.isFile() || stats.size === 0) continue;
    const current = existing.get(match[1]);
    if (!current || avatarExtensions.indexOf(match[2]) < avatarExtensions.indexOf(current.split(".").pop())) {
      existing.set(match[1], name);
    }
  }

  const owners = new Set();
  for (const item of items) {
    const match = typeof item.avatar === "string" ? githubAvatar.exec(item.avatar) : null;
    if (!match) continue;
    const owner = match[1].toLowerCase();
    requireValid(safeOwner(owner), "avatar owner");
    if (!ownerOverrides.has(owner)) owners.add(owner);
  }

  const resolved = new Map();
  const kept = new Set();
  let fetched = 0;
  let cached = 0;
  let missing = 0;
  const pending = [];
  for (const owner of [...owners].sort(compare)) {
    if (!refresh && existing.has(owner)) {
      const name = existing.get(owner);
      resolved.set(owner, `/assets/avatars/${name}`);
      kept.add(name);
      cached++;
    } else {
      pending.push(owner);
    }
  }
  const downloads = await mapLimit(pending, concurrency, async (owner) => [owner, await fetchAvatar(owner)]);
  for (const [owner, result] of downloads) {
    if (result === null) {
      console.warn(`Avatar not found for ${owner}; using the initial.`);
      resolved.set(owner, null);
      missing++;
      continue;
    }
    const { ext, body } = result ?? {};
    requireValid(avatarExtensions.includes(ext) && body?.length > 0, `avatar ${owner}`);
    const name = `${owner}.${ext}`;
    const target = `${dir.replace(/\/$/, "")}/${name}`;
    const temporary = `${target}.${process.pid}.tmp`;
    try {
      const fd = openSync(temporary, "wx");
      try {
        writeFileSync(fd, body);
      } finally {
        closeSync(fd);
      }
      renameSync(temporary, target);
    } finally {
      rmSync(temporary, { force: true });
    }
    resolved.set(owner, `/assets/avatars/${name}`);
    kept.add(name);
    fetched++;
  }

  let pruned = 0;
  for (const name of readdirSync(dir)) {
    const path = `${dir.replace(/\/$/, "")}/${name}`;
    if (kept.has(name) || !statSync(path).isFile()) continue;
    rmSync(path, { force: true });
    pruned++;
  }

  const rewritten = items.map((item) => {
    const match = typeof item.avatar === "string" ? githubAvatar.exec(item.avatar) : null;
    if (!match) return item;
    const owner = match[1].toLowerCase();
    return { ...item, avatar: ownerOverrides.has(owner) ? ownerOverrides.get(owner) : resolved.get(owner) };
  });
  return { items: rewritten, stats: { total: owners.size, fetched, cached, missing, pruned } };
}

export function validateItem(item) {
  requireValid(Boolean(matrix[`${item.kind}:${item.state}`]?.includes(item.resolution)) &&
    validDate(item.date) && nonempty(item.id) && nonempty(item.repo) && nonempty(item.ref) &&
    nonempty(item.title) && typeof item.confirmed === "boolean" &&
    Array.isArray(item.commit_urls) && item.commit_urls.every((url) => typeof url === "string" && githubCommit.test(url)) &&
    new Set(item.commit_urls.map(itemKey)).size === item.commit_urls.length &&
    (item.number === null || Number.isSafeInteger(item.number) && item.number > 0), "snapshot item");
  const { source, host, repo_host: repoHost, url, unavailable, avatar } = item;
  requireValid(unavailable ? source === "github" && host === "github.com" && repoHost === host &&
    item.kind === "patch" && item.state === "merged" && item.confirmed && url === null && avatar === null
    : itemKey(url) === item.id && new URL(url).hostname === host && (
      source === "github" && host === "github.com" && repoHost === host && optionalAvatar(avatar) ||
      source === "gitlab" && allowedGitlabHosts.has(host) && repoHost === host && avatar === null ||
      source === "emacs" && ["lists.gnu.org", "debbugs.gnu.org"].includes(host) && repoHost === "github.com" && optionalAvatar(avatar) ||
      source === "clojure" && ["ask.clojure.org", "clojure.atlassian.net"].includes(host) && repoHost === "github.com" && optionalAvatar(avatar) ||
      source === "tracker" && Object.hasOwn(trackerItems, host) && repoHost === "github.com" && optionalAvatar(avatar)
    ), "snapshot source");
}

export function buildSnapshot(config, records, local, fetched, consulted, updated_at) {
  requireValid(validDate(updated_at), "updated date");
  const { exclusions, textForbiddenOwners } = prepare(config, records, local);
  const byUrl = new Map();
  const fetchedStates = new Set();
  for (const item of fetched) {
    if (excludes(exclusions, item.url, item.repo)) continue;
    const key = itemKey(item.url);
    const identity = `${key} ${item.state}`;
    requireValid(!fetchedStates.has(identity), "snapshot (duplicate contribution)");
    fetchedStates.add(identity);
    const previous = byUrl.get(key);
    if (!previous || stateRank[item.state] > stateRank[previous.state]) byUrl.set(key, item);
  }
  for (const [key, item] of byUrl) {
    if (item.source !== "gitlab" || item.state !== "merged" || item.merged_at) continue;
    const original = byUrl.get(itemKey(`https://github.com/${item.repo}/pull/${item.number}`));
    if (original?.state === "merged" && original.title === item.title &&
        Date.parse(original.created_at) === Date.parse(item.created_at)) byUrl.delete(key);
  }
  const activeJudgments = new Set();
  const unverified = [];
  const changedClosures = [];
  const items = [];
  for (const [key, item] of byUrl) {
    const dated = { ...item, date: utcDate(item.created_at) };
    if (item.state === "closed" && item.kind === "patch") {
      const closedDate = utcDate(item.closed_at);
      const judgment = records.judgments[key];
      if (judgment) activeJudgments.add(key);
      if (judgment?.closed_at === closedDate) {
        Object.assign(dated, judgment, { closed_at: item.closed_at });
        if (judgment.resolution === "effectively_merged") dated.state = "merged";
      } else {
        dated.resolution = "unverified";
        dated.confirmed = false;
        unverified.push(key);
        if (judgment) changedClosures.push(key);
      }
    } else if (item.state === "merged") {
      utcDate(item.merged_at);
    } else if (item.state === "closed") {
      utcDate(item.closed_at);
    }
    items.push(dated);
  }

  const allowedConsultations = new Set(records.consulted
    .filter(({ url }) => !excludes(exclusions, url, githubItem.exec(url)[1])).map(({ url }) => itemKey(url)));
  for (const item of consulted) {
    if (excludes(exclusions, item.url, item.repo)) continue;
    const key = itemKey(item.url);
    requireValid(allowedConsultations.delete(key) && !byUrl.has(key) && item.kind === "issue" &&
      item.source === "github" && item.consulted === true, "consulted issue (unexpected or duplicate)");
    items.push(item);
  }
  requireValid(allowedConsultations.size === 0, "consulted issue (missing live result)");

  for (const item of records.emacs) {
    if (excludes(exclusions, item.url, item.repo)) continue;
    const number = debbugsItem.exec(item.url)?.[1];
    const commit_urls = item.commit_urls ?? (item.commit_url ? [item.commit_url] : []);
    items.push({ ...item, id: itemKey(item.url), source: "emacs", repo_host: "github.com",
      number: number ? Number(number) : null, avatar: `https://github.com/${item.repo.split("/")[0]}.png?size=80`, commit_urls });
  }
  for (const item of records.clojure) {
    if (excludes(exclusions, item.url, item.repo)) continue;
    const number = Number((askClojureItem.exec(item.url) ?? clojureJiraItem.exec(item.url))[1]);
    items.push({ ...item, id: itemKey(item.url), source: "clojure", repo_host: "github.com",
      number, avatar: `https://github.com/${item.repo.split("/")[0]}.png?size=80` });
  }
  for (const item of records.trackers) {
    if (excludes(exclusions, item.url, item.repo)) continue;
    const id = trackerItems[item.host].pattern.exec(item.url)[1];
    const commit_urls = item.commit_urls ?? (item.commit_url ? [item.commit_url] : []);
    items.push({ ...item, id: itemKey(item.url), source: "tracker", repo_host: "github.com",
      number: Number(id), avatar: `https://github.com/${item.repo.split("/")[0]}.png?size=80`, commit_urls });
  }
  for (const item of records.commits) {
    if (excludes(exclusions, item.url, item.repo)) continue;
    items.push({ ...item, id: itemKey(item.url), source: "github", repo_host: "github.com",
      number: null, avatar: `https://github.com/${item.repo.split("/")[0]}.png?size=80` });
  }
  const identities = new Set(items.filter(({ number }) => number !== null).map(
    ({ repo_host, repo, kind, number }) => repoItemKey(repo_host, repo, kind, number)));
  for (const row of records.historical) {
    if (excludes(exclusions, `https://github.com/${row.repo}/pull/${row.number}`, row.repo)) continue;
    requireValid(!identities.has(repoItemKey(row.repo_host, row.repo, row.kind, row.number)), "historical record (duplicate live patch)");
    items.push({ ...row, source: "github", ref: `#${row.number}`, confirmed: true });
  }

  const ordered = items.map(({
    id, kind, source, host, repo_host, repo, number, ref, title, url = null, state, date,
    created_at = null, merged_at = null, closed_at = null, avatar = null, resolution = null,
    confirmed = state !== "open", commit_urls = [], evidence_url = null, evidence_label = null,
    comment_url = null, consulted = false, unavailable = false,
  }) => ({
    id, kind, source, host, repo_host, repo, number, ref, title, url, state, date,
    created_at, merged_at, closed_at, avatar, resolution, confirmed, commit_urls, evidence_url,
    evidence_label, comment_url, consulted, unavailable,
  })).sort((a, b) => compare(b.date, a.date) || compare(b.created_at ?? "", a.created_at ?? "") ||
    compare(b.state, a.state) || compare(a.repo, b.repo) || (b.number ?? -1) - (a.number ?? -1) ||
    compare(a.id, b.id));

  const seen = new Set();
  const byKey = new Map();
  for (const item of ordered) {
    validateItem(item);
    requireValid(!seen.has(item.id), "snapshot (duplicate id)");
    seen.add(item.id);
    if (item.url) byKey.set(itemKey(item.url), item);
  }
  const featured = new Set();
  for (const entry of config.featured) {
    schema(entry, ["url", "en", "ja"], [], "featured entry");
    const key = itemKey(entry.url);
    const item = byKey.get(key);
    requireValid(!featured.has(key) && item?.kind === "patch" && item.state === "merged" &&
      nonempty(entry.en) && nonempty(entry.ja), "featured patch");
    featured.add(key);
  }
  const articleUrls = new Set();
  for (const entry of config.articles ?? []) {
    schema(entry, ["urls", "en", "ja"], [], "article entry");
    requireValid(Array.isArray(entry.urls) && entry.urls.length > 0 && typeof entry.en === "string" &&
      blogPath.test(entry.en) && typeof entry.ja === "string" && blogPath.test(entry.ja), "article entry");
    for (const url of entry.urls) {
      requireValid(typeof url === "string", "article entry");
      const key = itemKey(url);
      requireValid(!articleUrls.has(key), "article entry (duplicate URL)");
      requireValid(byKey.has(key), "article entry (unresolved URL)");
      articleUrls.add(key);
    }
  }
  const snapshot = { updated_at, items: ordered };
  assertPublic(snapshot, textForbiddenOwners);
  const orphaned = Object.keys(records.judgments).filter((key) =>
    !activeJudgments.has(key) && !excludes(exclusions, key, githubItem.exec(key)?.[1] ?? gitlabMrItem.exec(key)?.[2]));
  return { snapshot, unverified: unverified.sort(compare), changedClosures: changedClosures.sort(compare),
    orphaned: orphaned.sort(compare) };
}

export async function main(args = process.argv.slice(2), env = process.env, output = dataFile) {
  const { values } = parseArgs({ args, options: {
    "exclude-file": { type: "string" }, "no-exclude-file": { type: "boolean" }, "updated-at": { type: "string" },
    "refresh-avatars": { type: "boolean" },
  } });
  const local = readExclusions(values, env);
  const updatedAt = values["updated-at"] ?? new Date().toISOString().slice(0, 10);
  requireValid(validDate(updatedAt), "updated date");
  const config = readJson(new URL("../resources/contributions/config.json", import.meta.url));
  const records = readJson(new URL("../resources/contributions/records.json", import.meta.url));
  const { exclusions, textForbiddenOwners } = prepare(config, records, local);
  const token = env.GITHUB_TOKEN?.trim() ||
    execFileSync("gh", ["auth", "token", "--hostname", "github.com"], { encoding: "utf8" }).trim();

  const [github, ...gitlab] = await Promise.all([
    githubContributions(config.username, token, Math.max(Number(updatedAt.slice(0, 4)), new Date().getUTCFullYear())),
    ...config.gitlabHosts.map((host) => gitlabContributions(host, config.username)),
  ]);
  const consulted = [];
  for (const row of records.consulted) {
    if (!excludes(exclusions, row.url, githubItem.exec(row.url)[1])) consulted.push(await fetchConsulted(row, token));
  }
  const { snapshot, unverified, changedClosures, orphaned } =
    buildSnapshot(config, records, local, github.concat(...gitlab), consulted, updatedAt);

  const dryRun = values["no-exclude-file"];
  if (!dryRun) {
    const { items, stats } = await syncAvatars(snapshot.items, { refresh: Boolean(values["refresh-avatars"]) });
    items.forEach(validateItem);
    snapshot.items = items;
    assertPublic(snapshot, textForbiddenOwners);
    console.log(`Avatars: ${stats.total} (${stats.fetched} fetched, ${stats.cached} cached, ${stats.missing} missing, ` +
      `${stats.pruned} pruned).`);
    const temporary = new URL(`data.json.${process.pid}.tmp`, output);
    const fd = openSync(temporary, "wx");
    try {
      try {
        writeFileSync(fd, `${JSON.stringify(snapshot, null, 2)}\n`);
      } finally {
        closeSync(fd);
      }
      renameSync(temporary, output);
    } finally {
      rmSync(temporary, { force: true });
    }
  }

  const openEmacsBugs = records.emacs.filter(({ host, state }) => host === "debbugs.gnu.org" && state === "open");
  const closedEmacsBugs = await Promise.all(openEmacsBugs.map(async ({ ref, url }) => {
    try {
      const { data } = await request(new URL(url), { accept: "text/html", timeout: 180_000 });
      const doneBy = debbugsDoneBy(data);
      return doneBy === null ? null : `${ref} ${url} (Done: ${doneBy})`;
    } catch (error) {
      const bug = dryRun ? "Emacs bug" : `Emacs ${ref} ${url}`;
      console.warn(`Could not check ${bug}: ${error.message}`);
      return null;
    }
  }));

  const repos = new Set(snapshot.items.map(({ repo_host, repo }) => `${repo_host}/${repo.toLowerCase()}`));
  console.log(`Contributions: ${snapshot.items.length}. Repositories: ${repos.size}.`);
  for (const [label, keys] of [
    ["Unverified closed patches", unverified],
    ["Unverified closed patches (closure date changed)", changedClosures],
    ["Orphaned judgments", orphaned],
    ["Closed Emacs bugs still open in records", closedEmacsBugs.filter((bug) => bug !== null)],
  ]) {
    console.log(`${label}: ${keys.length}`);
    if (!dryRun) for (const key of keys) console.log(`  ${key}`);
  }
  if (dryRun) console.log("Dry run: snapshot unchanged.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Could not update contributions: ${error.message}`);
    process.exitCode = 1;
  });
}
