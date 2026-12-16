import { extractPageMetadata } from "./lib/extract.js";
import {
  buildHayagrivaYaml,
  cleanUrl,
  formatLocalDate,
  generateCitationKey,
  normalizeDate,
} from "./lib/hayagriva.js";

const elements = {
  typeSelect: document.getElementById("typeSelect"),
  includeAccessDate: document.getElementById("includeAccessDate"),
  notice: document.getElementById("notice"),
  yamlOutput: document.getElementById("yamlOutput"),
  copyBtn: document.getElementById("copyBtn"),
  copyBtnLabel: document.getElementById("copyBtnLabel"),
};

let currentEntry = null;
let copyTimer = null;

function showNotice(message) {
  if (!message) {
    elements.notice.classList.add("hidden");
    elements.notice.textContent = "";
    return;
  }
  elements.notice.textContent = message;
  elements.notice.classList.remove("hidden");
}

function autoResize() {
  elements.yamlOutput.style.height = "auto";
  elements.yamlOutput.style.height = `${Math.min(Math.max(elements.yamlOutput.scrollHeight + 2, 214), 360)}px`;
}

function renderYaml() {
  if (!currentEntry) return;
  elements.yamlOutput.value = buildHayagrivaYaml({
    ...currentEntry,
    type: elements.typeSelect.value,
    includeAccessDate: elements.includeAccessDate.checked,
    accessDate: formatLocalDate(),
  });
  autoResize();
}

function setMetadata(meta) {
  const url = cleanUrl(meta.url || "");
  const date = normalizeDate(meta.date || "");
  const key = generateCitationKey({
    authors: meta.authors,
    title: meta.title,
    url,
    date,
    siteName: meta.siteName,
  });

  currentEntry = {
    key,
    type: meta.type || "web",
    title: meta.title || "",
    authors: meta.authors || [],
    date,
    url,
    parentTitle: meta.siteName || "",
    parentType: meta.parentType || (meta.siteName ? "web" : "none"),
    doi: meta.doi || "",
    arxiv: meta.arxiv || "",
  };

  elements.typeSelect.value = currentEntry.type;
  renderYaml();
}

async function loadCurrentTab() {
  showNotice("");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      showNotice("アクティブなタブが見つかりませんでした。");
      return;
    }

    const fallback = {
      title: tab.title || "",
      authors: [],
      date: "",
      url: tab.url || "",
      siteName: "",
      type: "web",
      parentType: "none",
      doi: "",
      arxiv: "",
    };

    if (!/^https?:\/\//i.test(tab.url || "") || tab.id === undefined) {
      showNotice("基本情報（タイトル・URL）のみ取得しました。");
      setMetadata(fallback);
      return;
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractPageMetadata,
      });
      setMetadata(results?.[0]?.result || fallback);
    } catch {
      showNotice("基本情報（タイトル・URL）のみ取得しました。");
      setMetadata(fallback);
    }
  } catch {
    showNotice("タブ情報の取得に失敗しました。");
  }
}

async function copyYaml() {
  try {
    await navigator.clipboard.writeText(elements.yamlOutput.value);
  } catch {
    elements.yamlOutput.focus();
    elements.yamlOutput.select();
    document.execCommand("copy");
  }

  elements.copyBtnLabel.textContent = "コピーしました";
  elements.copyBtn.classList.add("copied");
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    elements.copyBtnLabel.textContent = "コピー";
    elements.copyBtn.classList.remove("copied");
  }, 1500);
}

elements.typeSelect.addEventListener("change", renderYaml);
elements.includeAccessDate.addEventListener("change", renderYaml);
elements.copyBtn.addEventListener("click", copyYaml);

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    copyYaml();
  }
});

loadCurrentTab();
