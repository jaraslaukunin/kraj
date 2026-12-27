import { builds } from "./downloads.mjs";

const id = new URLSearchParams(location.search).get("build");
if (Object.hasOwn(builds, id)) {
  const build = builds[id];
  const link = document.querySelector("#download-again");
  const note = document.querySelector("#build-note");
  link.href =
    "https://github.com/jaraslaukunin/kraj/releases/download/v" +
    build.file.split("-")[1] +
    "/" +
    build.file;
  link.download = build.file;
  note.textContent = build.note;
  note.hidden = false;
  document.querySelector("#retry").hidden = false;
  document.querySelector("#choose-build").hidden = true;
  document.querySelector("#" + build.guide + "-guide").hidden = false;
  if (new URL(link.href).origin === location.origin) {
    link.click();
  } else {
    const transfer = document.createElement("iframe");
    transfer.hidden = true;
    transfer.title = "Загрузка установщика";
    transfer.src = link.href;
    document.body.append(transfer);
  }
} else {
  document.querySelector("#thanks-title").textContent = "Скачать Kraj";
}

const status = document.querySelector(".copy-status");
for (const button of document.querySelectorAll(".copy-command")) {
  button.addEventListener("click", async () => {
    const code = button.closest(".command").querySelector("code");
    try {
      await navigator.clipboard.writeText(code.textContent);
      for (const previous of document.querySelectorAll(".copy-command")) {
        previous.textContent = "Скопировать";
      }
      button.textContent = "Скопировано";
      status.textContent = "Команда скопирована.";
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "Команда выделена. Нажмите ⌘C, чтобы скопировать.";
    }
  });
}
