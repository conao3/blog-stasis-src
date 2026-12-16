for (const box of document.querySelectorAll(".sanlab-embed[data-src]")) {
  const trigger = box.querySelector("a.sanlab-embed-cover");
  if (!trigger) continue;
  trigger.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const src = box.dataset.src;
    const title = box.dataset.title || "ブラウザ内の実験環境";
    const iframe = document.createElement("iframe");
    iframe.className = "sanlab-embed-frame";
    iframe.src = src;
    iframe.title = title;
    iframe.loading = "lazy";
    iframe.allow = "clipboard-read; clipboard-write";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;

    const footer = document.createElement("div");
    footer.className = "sanlab-embed-footer";
    const link = document.createElement("a");
    link.href = src;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "別タブで開く";
    footer.appendChild(link);

    box.classList.add("sanlab-embed-active");
    box.replaceChildren(iframe, footer);
  });
}
