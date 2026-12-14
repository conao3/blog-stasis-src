for (const card of document.querySelectorAll(".speakerdeck-card[data-id]")) {
  card.querySelector("a").addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const title = card.querySelector(".speakerdeck-card-title")?.textContent ?? "Speaker Deck";
    const iframe = document.createElement("iframe");
    iframe.className = "speakerdeck-card-player";
    iframe.src = `https://speakerdeck.com/player/${card.dataset.id}`;
    iframe.title = title;
    iframe.allow = "fullscreen";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    card.replaceChildren(iframe);
  });
}
