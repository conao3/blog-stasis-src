const contributions = document.querySelector("[data-contributions]");
const controls = contributions.querySelector(".contributions-controls");
const kindButtons = [...controls.querySelectorAll(".contributions-kind button[data-kind]")];
const stateButtons = [...controls.querySelectorAll(".contributions-state button[data-state]")];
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
  const term = q.toLowerCase();
  let visible = 0;
  for (const group of years) {
    let matches = 0;
    for (const row of group.rows) {
      row.element.hidden = Boolean((year && group.year !== year) ||
        (kind !== "all" && row.kind !== kind) ||
        (state !== "all" && row.state !== state) || !row.search.includes(term));
      if (!row.element.hidden) matches += 1;
    }
    group.section.hidden = matches === 0;
    group.count.textContent = matches;
    visible += matches;
  }
  for (const button of kindButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
  }
  for (const button of stateButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.state === state));
  }
  count.textContent = count.dataset.countTemplate.replace("{count}", visible).replace("{total}", total);
  empty.hidden = visible !== 0;
}

function restore() {
  const params = new URLSearchParams(location.search);
  filters = validate(Object.fromEntries(Object.keys(defaults).map((key) => [key, params.get(key)])));
  yearSelect.value = filters.year;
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
yearSelect.addEventListener("change", () => update({ year: yearSelect.value }));
search.addEventListener("input", () => update({ q: search.value }));
reset.addEventListener("click", () => {
  yearSelect.value = defaults.year;
  search.value = defaults.q;
  update(defaults);
  kindButtons[0].focus();
});
addEventListener("popstate", restore);

for (const image of contributions.querySelectorAll(".contribution-avatar img")) {
  const fallback = () => {
    image.hidden = true;
    const letter = image.previousElementSibling;
    if (letter) letter.hidden = false;
  };
  image.addEventListener("error", fallback);
  if (image.complete && image.naturalWidth === 0) fallback();
}

restore();
controls.hidden = false;
