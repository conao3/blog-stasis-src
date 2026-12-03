import { execFileSync } from "node:child_process";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

const dataFile = new URL("../resources/contributions/data.json", import.meta.url);
const githubApi = "https://api.github.com";
const gitlabHosts = new Set(["gitlab.com", "gitlab.gnome.org"]);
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

async function getJson(url, token) {
  const headers = { "User-Agent": "oss-contributions/1.0", Accept: "application/json" };
  if (url.origin === githubApi && token) headers.Authorization = `Bearer ${token}`;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (response.ok) {
      const data = await response.json();
      if (data?.incomplete_results !== true) return { data, headers: response.headers };
      if (attempt === attempts - 1) throw new Error(`${url.host}: incomplete search results`);
    } else {
      await response.body?.cancel();
      if (![403, 429].includes(response.status) || attempt === attempts - 1) {
        throw new Error(`${url.host}: HTTP ${response.status} for ${url.pathname}`);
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
    const { data } = await getJson(url, token);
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
    return [
      ...await githubSearch(query, token, searchQualifier(field, left), left),
      ...await githubSearch(query, token, searchQualifier(field, right), right),
    ];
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

function contribution(host, state, item) {
  const github = host === "github.com";
  const url = new URL(github ? item.html_url : item.web_url);
  const pattern = github ? /^\/([^/]+\/[^/]+)\/pull\/(\d+)\/?$/ : /^\/(.+\/[^/]+)\/-\/merge_requests\/(\d+)\/?$/;
  const match = url.pathname.match(pattern);
  if (url.origin !== `https://${host}` || url.username || url.password || !match || typeof item.title !== "string") {
    throw new Error(`${host}: invalid contribution`);
  }
  const [, repo, number] = match;
  return {
    host, repo, number: Number(number), title: item.title,
    url: `https://${host}/${repo}/${github ? "pull" : "-/merge_requests"}/${Number(number)}`,
    state, date: null, created_at: item.created_at,
    merged_at: state === "open" ? null : github ? item.pull_request?.merged_at : item.merged_at,
    avatar: github ? `https://github.com/${repo.split("/")[0]}.png?size=80` : null,
  };
}

async function githubContributions(username, token, year) {
  const qualifiers = `is:pr is:public author:${username} -user:${username}`;
  const mergedQuery = `${qualifiers} is:merged`;
  const firstSearchDate = seconds("1970-01-01");
  const merged = await githubSearch(mergedQuery, token, "merged:<2018-01-01", {
    field: "merged", first: firstSearchDate, last: endOfDay("2017-12-31"), unboundedFirst: true,
  });
  for (let start = 2018; start <= year; start++) {
    merged.push(...await githubSearch(mergedQuery, token, `merged:${start}-01-01..${start}-12-31`, {
      field: "merged", first: seconds(`${start}-01-01`), last: endOfDay(`${start}-12-31`),
    }));
  }
  const open = await githubSearch(`${qualifiers} is:open`, token, null, {
    field: "created", first: firstSearchDate, last: endOfDay(`${year}-12-31`), unboundedFirst: true, unboundedLast: true,
  });
  return [
    ...merged.map((item) => contribution("github.com", "merged", item)),
    ...open.map((item) => contribution("github.com", "open", item)),
  ];
}

async function gitlabContributions(host, username) {
  const result = [];
  const seen = new Set();
  let page = 1;
  while (page) {
    const url = requestParams(`https://${host}/api/v4/merge_requests`, {
      author_username: username, scope: "all", per_page: pageSize, page,
    });
    const { data, headers } = await getJson(url);
    if (!Array.isArray(data)) throw new Error(`${host}: invalid merge request response`);
    for (const item of data) {
      if (!Number.isInteger(item.id) || seen.has(item.id)) throw new Error(`${host}: invalid pagination`);
      seen.add(item.id);
      if (item.state === "merged" || item.state === "opened") {
        result.push(contribution(host, item.state === "opened" ? "open" : "merged", item));
      }
    }
    const next = headers.get("x-next-page");
    if (next && Number(next) !== page + 1) throw new Error(`${host}: invalid next page`);
    page = next || (next === null && data.length === pageSize) ? page + 1 : 0;
  }
  return result;
}

function urlKey(value) {
  const url = new URL(value);
  const key = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  return url.hostname === "github.com" ? key.toLowerCase() : key;
}

function exclusionSet(config, local, field, normalize) {
  return new Set([config, local].flatMap((source) => {
    const values = Object.hasOwn(source, field) ? source[field] : [];
    if (!Array.isArray(values) || values.some((value) => typeof value !== "string" || !value.trim())) {
      throw new Error(`Invalid ${field} in contributions exclusions`);
    }
    return values.map(normalize);
  }));
}

function repositoryCounts(items) {
  const counts = new Map();
  for (const { host, repo } of items) {
    const key = `${host}/${repo}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

async function main() {
  const { values } = parseArgs({ options: { "exclude-file": { type: "string" } } });
  const config = readJson(new URL("../resources/contributions/config.json", import.meta.url));
  const excludeFile = values["exclude-file"] ?? process.env.CONTRIBUTIONS_EXCLUDE_FILE;
  const local = excludeFile ? readJson(excludeFile) : {};
  if (!local || typeof local !== "object" || Array.isArray(local)) throw new Error("Invalid contributions exclusion file");
  const excludeOwners = exclusionSet(config, local, "excludeOwners", (value) => value.trim().toLowerCase());
  const excludeUrls = exclusionSet(config, local, "excludeUrls", (value) => urlKey(value.trim()));
  const { username } = config;
  if (!/^[\w-]+$/.test(username) || !config.gitlabHosts.every((host) => gitlabHosts.has(host))) {
    throw new Error("Invalid contributions account or GitLab host");
  }
  excludeOwners.add(username.toLowerCase());

  let previous = [];
  try {
    previous = readJson(dataFile).items;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const token = process.env.GITHUB_TOKEN?.trim()
    || execFileSync("gh", ["auth", "token", "--hostname", "github.com"], { encoding: "utf8" }).trim();
  const updated_at = new Date().toISOString().slice(0, 10);
  const [github, ...gitlab] = await Promise.all([
    githubContributions(username, token, Number(updated_at.slice(0, 4))),
    ...config.gitlabHosts.map((host) => gitlabContributions(host, username)),
  ]);
  const githubByUrl = new Map(github.map((item) => [urlKey(item.url), item]));
  const byUrl = new Map();
  for (const item of github.concat(...gitlab)) {
    const key = urlKey(item.url);
    const namespace = item.repo.toLowerCase().split("/").slice(0, -1);
    if (excludeUrls.has(key) || namespace.some((_, index) => excludeOwners.has(namespace.slice(0, index + 1).join("/")))) continue;
    if (item.host !== "github.com" && item.state === "merged" && !item.merged_at) {
      const original = githubByUrl.get(urlKey(`https://github.com/${item.repo}/pull/${item.number}`));
      if (original?.title === item.title && Date.parse(original.created_at) === Date.parse(item.created_at)) continue;
    }
    const date = Date.parse(item.state === "merged" ? item.merged_at : item.created_at);
    if (!Number.isFinite(date)) throw new Error(`${item.host}: missing ${item.state === "merged" ? "merge" : "creation"} timestamp for ${item.url}`);
    item.date = new Date(date).toISOString().slice(0, 10);
    if (byUrl.get(key)?.state !== "merged") byUrl.set(key, item);
  }
  const items = [...byUrl.values()].sort((a, b) =>
    compare(b.date, a.date) || compare(b.state, a.state) || compare(a.repo, b.repo) ||
    b.number - a.number || compare(a.url, b.url));

  const oldRepos = repositoryCounts(previous);
  const repos = repositoryCounts(items);
  const newRepos = [...repos.keys()].filter((repo) => !oldRepos.has(repo)).sort(compare);
  console.log(`Contributions: ${previous.length} → ${items.length}. Repositories: ${oldRepos.size} → ${repos.size}.`);
  console.log(`New repositories: ${newRepos.length}`);
  for (const repo of newRepos) console.log(`  + ${repo} (${repos.get(repo)})`);

  const temporary = new URL(`data.json.${process.pid}.tmp`, dataFile);
  try {
    writeFileSync(temporary, `${JSON.stringify({ updated_at, items }, null, 2)}\n`, { flag: "wx" });
    renameSync(temporary, dataFile);
  } finally {
    rmSync(temporary, { force: true });
  }
}

main().catch((error) => {
  console.error(`Could not update contributions: ${error.message}`);
  process.exitCode = 1;
});
