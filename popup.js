import { extractPageMetadata } from "./lib/extract.js";
import { changeType, changeAccessDate, editorState } from "./lib/editor.js";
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

let copyTimer = null;
let copying = false;
let ready = false;

function showNotice(message) {
  if (!message) {
    elements.notice.classList.add("hidden");
    elements.notice.textContent = "";
    return;
  }
  elements.notice.textContent = message;
  elements.notice.classList.remove("hidden");
}

function syncControls() {
  const state = editorState(elements.yamlOutput.value);
  elements.typeSelect.disabled = !ready || !state.type;
  elements.includeAccessDate.disabled = !ready || state.accessDate === undefined;
  if (state.type) elements.typeSelect.value = state.type;
  if (state.accessDate !== undefined) elements.includeAccessDate.checked = state.accessDate;
  elements.copyBtn.disabled = !ready || !elements.yamlOutput.value.trim();
  elements.copyBtn.setAttribute("aria-busy", String(copying));
}

function resetCopyFeedback() {
  clearTimeout(copyTimer);
  elements.copyBtnLabel.textContent = "Copy";
}

function onEdit() {
  resetCopyFeedback();
  syncControls();
  autoResize();
  showNotice("");
}

function applyEdit(edit) {
  if (!edit) {
    syncControls();
    return;
  }
  elements.yamlOutput.setRangeText(edit.text, edit.start, edit.end, "preserve");
  onEdit();
}

function autoResize() {
  const scrollTop = elements.yamlOutput.scrollTop;
  elements.yamlOutput.style.height = "auto";
  elements.yamlOutput.style.height = `${Math.min(Math.max(elements.yamlOutput.scrollHeight + 2, 214), 360)}px`;
  elements.yamlOutput.scrollTop = scrollTop;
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

  const entry = {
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

  elements.yamlOutput.value = buildHayagrivaYaml({ ...entry, accessDate: formatLocalDate() });
  ready = true;
  elements.yamlOutput.disabled = false;
  onEdit();
}

async function loadCurrentTab() {
  showNotice("Extracting citation metadata…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      showNotice("No active tab found.");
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
      setMetadata(fallback);
    }
  } catch {
    showNotice("Failed to retrieve tab information.");
  }
}

async function copyYaml() {
  if (!ready || copying || !elements.yamlOutput.value.trim()) return;
  const value = elements.yamlOutput.value;
  copying = true;
  resetCopyFeedback();
  syncControls();
  let success = false;
  try {
    await navigator.clipboard.writeText(value);
    success = true;
  } catch {
    // Keep the caret, selection, and focus intact when using the legacy fallback.
    const editor = elements.yamlOutput;
    const focused = document.activeElement;
    const selection = [editor.selectionStart, editor.selectionEnd, editor.selectionDirection];
    const scroll = [editor.scrollLeft, editor.scrollTop];
    try {
      // Do not copy changed text after an asynchronous clipboard failure.
      if (editor.value === value) {
        editor.focus();
        editor.select();
        success = document.execCommand("copy");
      }
    } catch {
      success = false;
    } finally {
      editor.setSelectionRange(...selection);
      focused?.focus();
      [editor.scrollLeft, editor.scrollTop] = scroll;
    }
  } finally {
    copying = false;
    syncControls();
  }

  if (!success) {
    showNotice("Failed to copy. Please select the YAML and copy it manually.");
    return;
  }
  showNotice("");
  if (elements.yamlOutput.value !== value) return;
  elements.copyBtnLabel.textContent = "Copied";
  copyTimer = setTimeout(resetCopyFeedback, 1500);
}

elements.typeSelect.addEventListener("change", () => {
  applyEdit(changeType(elements.yamlOutput.value, elements.typeSelect.value));
});
elements.includeAccessDate.addEventListener("change", () => {
  applyEdit(changeAccessDate(elements.yamlOutput.value, elements.includeAccessDate.checked, formatLocalDate()));
});
elements.yamlOutput.addEventListener("input", onEdit);
elements.copyBtn.addEventListener("click", copyYaml);

document.addEventListener("keydown", (event) => {
  if (!event.isComposing && (event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    copyYaml();
  }
});

loadCurrentTab();
