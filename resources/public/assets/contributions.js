const contributions = document.querySelector("[data-contributions]");
const controls = contributions.querySelector(".contributions-controls");
const quick = contributions.querySelector(".contributions-quick");
const highlights = contributions.querySelector(".contributions-highlights");
const kindButtons = [...controls.querySelectorAll(".contributions-kind button[data-kind]")];
const stateButtons = [...controls.querySelectorAll(".contributions-state button[data-state]")];
const yearBars = [...contributions.querySelectorAll("[data-year-bar]")];
const quickButtons = quick ? [...quick.querySelectorAll("[data-quick-query]")] : [];
const yearSelect = controls.querySelector("#contributions-year");
const search = controls.querySelector("#contributions-search");
const count = contributions.querySelector(".contributions-result-count");
const empty = contributions.querySelector(".contributions-empty");
const reset = empty.querySelector("button");
const years = [...contributions.querySelectorAll(".contributions-year")].map((section) => ({
  section,
  year: section.dataset.year,
  count: section.querySelector(".contributions-year-count"),
  rows: [...section.querySelectorAll(".contribution-item")].map((element) => ({
    element,
    kind: element.dataset.kind,
    state: element.dataset.state,
    search: element.dataset.search.toLowerCase(),
  })),
}));
const total = years.reduce((sum, { rows }) => sum + rows.length, 0);
const kinds = new Set(kindButtons.map((button) => button.dataset.kind));
const states = new Set(stateButtons.map((button) => button.dataset.state));
const availableYears = new Set(years.map(({ year }) => year));
const defaults = { kind: "all", state: "all", year: "", q: "" };
let filters = defaults;

function validate({ kind, state, year, q }) {
  return {
    kind: kinds.has(kind) ? kind : defaults.kind,
    state: states.has(state) ? state : defaults.state,
    year: availableYears.has(year) ? year : defaults.year,
    q: typeof q === "string" ? q.trim() : defaults.q,
  };
}

function apply({ kind, state, year, q }) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const kindCounts = { all: 0 };
  const stateCounts = { all: 0 };
  let visible = 0;
  for (const group of years) {
    let matches = 0;
    const inYear = !year || group.year === year;
    for (const row of group.rows) {
      const base = inYear && terms.every((term) => row.search.includes(term));
      const kindMatch = kind === "all" || row.kind === kind;
      const stateMatch = state === "all" || row.state === state;
      if (base && stateMatch) {
        kindCounts.all += 1;
        kindCounts[row.kind] = (kindCounts[row.kind] ?? 0) + 1;
      }
      if (base && kindMatch) {
        stateCounts.all += 1;
        stateCounts[row.state] = (stateCounts[row.state] ?? 0) + 1;
      }
      row.element.hidden = !(base && kindMatch && stateMatch);
      if (!row.element.hidden) matches += 1;
    }
    group.section.hidden = matches === 0;
    group.count.textContent = matches;
    visible += matches;
  }
  for (const button of kindButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
    button.textContent = `${button.dataset.label} (${kindCounts[button.dataset.kind] ?? 0})`;
  }
  for (const button of stateButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.state === state));
    button.textContent = `${button.dataset.label} (${stateCounts[button.dataset.state] ?? 0})`;
  }
  for (const bar of yearBars) {
    bar.setAttribute("aria-pressed", String(bar.dataset.yearBar === year));
  }
  const query = q.toLowerCase();
  for (const button of quickButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.quickQuery.toLowerCase() === query));
  }
  yearSelect.value = year;
  if (highlights) {
    highlights.hidden = kind !== defaults.kind || state !== defaults.state || year !== defaults.year || q !== defaults.q;
  }
  count.textContent = count.dataset.countTemplate.replace("{count}", visible).replace("{total}", total);
  empty.hidden = visible !== 0;
}

function restore() {
  const params = new URLSearchParams(location.search);
  filters = validate(Object.fromEntries(Object.keys(defaults).map((key) => [key, params.get(key)])));
  search.value = filters.q;
  apply(filters);
}

function update(changes) {
  filters = validate({ ...filters, ...changes });
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(filters)) {
    if (value !== defaults[key]) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, "", url);
  apply(filters);
}

for (const button of kindButtons) {
  button.addEventListener("click", () => update({ kind: button.dataset.kind }));
}
for (const button of stateButtons) {
  button.addEventListener("click", () => update({ state: button.dataset.state }));
}
for (const bar of yearBars) {
  bar.addEventListener("click", () => update({ year: filters.year === bar.dataset.yearBar ? defaults.year : bar.dataset.yearBar }));
  bar.disabled = false;
}
for (const button of quickButtons) {
  button.addEventListener("click", () => {
    const query = button.dataset.quickQuery;
    const q = filters.q.toLowerCase() === query.toLowerCase() ? defaults.q : query;
    search.value = q;
    update({ q });
  });
}
yearSelect.addEventListener("change", () => update({ year: yearSelect.value }));
search.addEventListener("input", () => update({ q: search.value }));
reset.addEventListener("click", () => {
  search.value = defaults.q;
  update(defaults);
  kindButtons[0].focus();
});
addEventListener("popstate", restore);
document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  const active = document.activeElement;
  if (
    active &&
    (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT" ||
      active.isContentEditable)
  ) {
    return;
  }
  event.preventDefault();
  search.focus();
  search.select();
});

for (const image of contributions.querySelectorAll(".contribution-avatar img, .contributions-highlight img")) {
  const fallback = () => {
    image.hidden = true;
    const letter = image.previousElementSibling;
    if (letter?.classList.contains("contribution-avatar-fallback")) letter.hidden = false;
  };
  image.addEventListener("error", fallback);
  if (image.complete && image.naturalWidth === 0) fallback();
}

restore();
controls.hidden = false;
if (quick) quick.hidden = false;
