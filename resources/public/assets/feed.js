for (const box of document.querySelectorAll(".feed-copy")) {
  const input = box.querySelector("input");
  const button = box.querySelector("button");
  input.addEventListener("focus", () => input.select());
  if (!navigator.clipboard) continue;
  const label = button.textContent;
  button.hidden = false;
  button.addEventListener("click", () => {
    navigator.clipboard.writeText(input.value).then(
      () => {
        button.textContent = document.documentElement.lang === "en" ? "Copied" : "コピーしました";
        setTimeout(() => {
          button.textContent = label;
        }, 2000);
      },
      () => input.select(),
    );
  });
}

const controls = document.querySelector(".feed-controls");
if (controls) {
  const select = controls.querySelector("#feed-tag");
  const buttons = [...controls.querySelectorAll(".feed-lang button")];
  const input = document.querySelector(".feed-copy input");
  const openLink = document.querySelector(".feed-open");
  const siteUrl = controls.dataset.siteUrl || location.origin;
  const validTags = new Set([...select.options].map((o) => o.value));
  const validLangs = new Set(buttons.map((b) => b.dataset.lang));

  let currentTag = "";
  let currentLang = "";

  const availableLangs = () => {
    const opt = select.selectedOptions[0];
    return new Set((opt?.dataset.langs || "").split(/\s+/).filter(Boolean));
  };

  const render = () => {
    select.value = currentTag;
    const langs = availableLangs();
    if (currentLang && !langs.has(currentLang)) {
      currentLang = "";
    }
    for (const button of buttons) {
      const code = button.dataset.lang;
      const disabled = Boolean(code && !langs.has(code));
      button.disabled = disabled;
      button.setAttribute("aria-pressed", String(code === currentLang));
    }
    const path = currentTag
      ? `/tags/${currentTag}${currentLang ? `.${currentLang}` : ""}.xml`
      : `/feed${currentLang ? `.${currentLang}` : ""}.xml`;
    if (input) input.value = `${siteUrl}${path}`;
    if (openLink) {
      openLink.setAttribute("href", path);
      openLink.textContent = `${path.slice(path.lastIndexOf("/") + 1)} を開く`;
    }
  };

  const syncUrl = () => {
    const url = new URL(location.href);
    if (currentTag) url.searchParams.set("tag", currentTag);
    else url.searchParams.delete("tag");
    if (currentLang) url.searchParams.set("lang", currentLang);
    else url.searchParams.delete("lang");
    history.replaceState(null, "", url);
  };

  const applyFromUrl = () => {
    const params = new URLSearchParams(location.search);
    const t = params.get("tag") || "";
    const l = params.get("lang") || "";
    currentTag = validTags.has(t) ? t : "";
    currentLang = validLangs.has(l) ? l : "";
    render();
  };

  select.addEventListener("change", () => {
    currentTag = select.value;
    render();
    syncUrl();
  });

  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (button.disabled) return;
      currentLang = button.dataset.lang;
      render();
      syncUrl();
    });
  }

  addEventListener("popstate", applyFromUrl);
  controls.hidden = false;
  applyFromUrl();
}
