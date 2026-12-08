for (const list of document.querySelectorAll(".post-list")) {
  const group = list.querySelector(".lang-filter");
  if (!group) continue;
  const buttons = [...group.querySelectorAll("button")];
  const filters = buttons.map((button) => button.dataset.filter);
  const feed = list.closest("article")?.querySelector(".tag-feed-link");
  const feedName = feed?.querySelector(".tag-feed-name");
  const apply = () => {
    const value = new URLSearchParams(location.search).get("lang");
    const filter = filters.includes(value) ? value : "";
    if (filter) list.dataset.filter = filter;
    else delete list.dataset.filter;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    }
    if (feed) {
      const key = filter === "ja" ? "Ja" : filter === "en" ? "En" : "All";
      const href = feed.dataset[`feed${key}`] || feed.dataset.feedAll;
      const title = feed.dataset[`title${key}`] || feed.dataset.titleAll;
      if (href) {
        feed.setAttribute("href", href);
        if (feedName) feedName.textContent = href.slice(href.lastIndexOf("/") + 1);
      }
      if (title) feed.setAttribute("title", title);
    }
  };
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const url = new URL(location.href);
      if (button.dataset.filter) url.searchParams.set("lang", button.dataset.filter);
      else url.searchParams.delete("lang");
      history.replaceState(null, "", url);
      apply();
    });
  }
  addEventListener("popstate", apply);
  group.hidden = false;
  apply();
}
