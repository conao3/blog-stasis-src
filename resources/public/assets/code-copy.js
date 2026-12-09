if (navigator.clipboard) {
  const isEn = document.documentElement.lang === "en";
  const copyLabel = isEn ? "Copy" : "コピー";
  const copiedLabel = isEn ? "Copied" : "コピーしました";

  for (const pre of document.querySelectorAll(".content pre")) {
    const code = pre.querySelector("code");
    if (!code || pre.classList.contains("source-text")) continue;
    const wrapper = document.createElement("div");
    wrapper.className = "code-block";
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "code-copy-btn";
    button.textContent = copyLabel;
    button.setAttribute("aria-label", isEn ? "Copy code" : "コードをコピー");
    let timer = null;
    button.addEventListener("click", () => {
      navigator.clipboard.writeText(code.textContent).then(
        () => {
          button.textContent = copiedLabel;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            button.textContent = copyLabel;
            timer = null;
          }, 2000);
        },
        () => getSelection().selectAllChildren(code),
      );
    });
    wrapper.appendChild(button);
  }
}
