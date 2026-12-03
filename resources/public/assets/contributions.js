const contributions = document.querySelector("[data-contributions]");
const controls = contributions.querySelector(".contributions-controls");
const buttons = [...controls.querySelectorAll("button[data-state]")];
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
    state: element.dataset.state,
    search: element.dataset.search.toLowerCase(),
  })),
}));
const total = years.reduce((sum, { rows }) => sum + rows.length, 0);
const states = buttons.map((button) => button.dataset.state);

const apply = (state, year, query) => {
  const term = query.trim().toLowerCase();
  let visible = 0;
  for (const group of years) {
    let matches = 0;
    for (const row of group.rows) {
      row.element.hidden = Boolean((year && group.year !== year) ||
        (state !== "all" && row.state !== state) || !row.search.includes(term));
      if (!row.element.hidden) matches += 1;
    }
    group.section.hidden = matches === 0;
    group.count.textContent = matches;
    visible += matches;
  }
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(button.dataset.state === state));
  }
  count.textContent = count.dataset.countTemplate.replace("{count}", visible).replace("{total}", total);
  empty.hidden = visible !== 0;
};

const restore = () => {
  const params = new URLSearchParams(location.search);
  const state = states.includes(params.get("state")) ? params.get("state") : "all";
  yearSelect.value = years.some(({ year }) => year === params.get("year")) ? params.get("year") : "";
  search.value = params.get("q") ?? "";
  apply(state, yearSelect.value, search.value);
};

const update = (state) => {
  const url = new URL(location.href);
  const entries = { state: state === "all" ? "" : state, year: yearSelect.value, q: search.value.trim() };
  for (const [key, value] of Object.entries(entries)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, "", url);
  apply(state, entries.year, entries.q);
};

const updateCurrentState = () => update(controls.querySelector('[aria-pressed="true"]').dataset.state);

for (const button of buttons) {
  button.addEventListener("click", () => update(button.dataset.state));
}
yearSelect.addEventListener("change", updateCurrentState);
search.addEventListener("input", updateCurrentState);
reset.addEventListener("click", () => {
  yearSelect.value = "";
  search.value = "";
  buttons[0].focus();
  update("all");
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
