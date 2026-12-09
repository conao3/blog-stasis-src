for (const list of document.querySelectorAll(".post-list")) {
  const group = list.querySelector(".lang-filter");
  const searchWrap = list.querySelector(".post-search-wrap");
  const searchInput = list.querySelector("#post-search");
  const countEl = list.querySelector(".post-result-count");
  const emptyEl = list.querySelector(".post-empty");
  const clearBtn = emptyEl ? emptyEl.querySelector("button") : null;
  if (!group && !searchWrap) continue;

  const buttons = group ? [...group.querySelectorAll("button")] : [];
  const filters = buttons.map((button) => button.dataset.filter);
  const feed = list.querySelector(".tag-feed-link");
  const rows = [...list.querySelectorAll("ul > li")].map((element) => ({
    element,
    langs: new Set((element.dataset.langs || "").split(/\s+/).filter(Boolean)),
    search: (element.dataset.search || element.textContent || "").toLowerCase(),
  }));

  const apply = () => {
    const params = new URLSearchParams(location.search);
    const rawLang = params.get("lang");
    const filter = filters.includes(rawLang) ? rawLang : "";
    const query = searchInput ? (params.get("q") || "").trim() : "";
    const terms = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];

    if (filter) list.dataset.filter = filter;
    else delete list.dataset.filter;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    }
    if (searchInput && searchInput.value.trim() !== query) {
      searchInput.value = query;
    }
    if (feed && feed.dataset.feedTag) {
      const feedParams = new URLSearchParams({ tag: feed.dataset.feedTag });
      if (filter) feedParams.set("lang", filter);
      feed.setAttribute("href", `/feed/?${feedParams.toString()}`);
    }

    if (searchWrap) {
      let langTotal = 0;
      let visible = 0;
      for (const row of rows) {
        const langMatch = !filter || row.langs.has(filter);
        if (langMatch) langTotal += 1;
        const termMatch = terms.length === 0 || terms.every((t) => row.search.includes(t));
        row.element.hidden = !(langMatch && termMatch);
        if (langMatch && termMatch) visible += 1;
      }
      if (countEl) {
        if (terms.length > 0) {
          countEl.textContent = `${visible} / ${langTotal} 件`;
          countEl.hidden = false;
        } else {
          countEl.textContent = "";
          countEl.hidden = true;
        }
      }
      if (emptyEl) {
        emptyEl.hidden = visible !== 0;
      }
    }
  };

  const updateUrl = (lang, query) => {
    const url = new URL(location.href);
    if (lang !== undefined) {
      if (lang) url.searchParams.set("lang", lang);
      else url.searchParams.delete("lang");
    }
    if (query !== undefined) {
      const trimmed = query.trim();
      if (trimmed) url.searchParams.set("q", trimmed);
      else url.searchParams.delete("q");
    }
    history.replaceState(null, "", url);
    apply();
  };

  for (const button of buttons) {
    button.addEventListener("click", () => updateUrl(button.dataset.filter, undefined));
  }
  if (searchInput) {
    searchInput.addEventListener("input", () => updateUrl(undefined, searchInput.value));
  }
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      updateUrl("", "");
      if (searchInput) searchInput.focus();
    });
  }

  addEventListener("popstate", apply);
  if (group) group.hidden = false;
  if (searchWrap) searchWrap.hidden = false;
  apply();
}
