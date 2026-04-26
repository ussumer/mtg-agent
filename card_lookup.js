const DATA_PATH = "downloads/ebd-full/ebd_cards_zh.json";
const DOCS = {
  terminology: {
    title: "SVE 中文术语表",
    path: "docs/sve-terminology.md"
  },
  rules: {
    title: "SVE 规则速查",
    path: "docs/sve-rules.md"
  }
};

const ui = {
  stepExpansion: document.getElementById("step-expansion"),
  stepSearch: document.getElementById("step-search"),
  result: document.getElementById("result"),
  expansionSelect: document.getElementById("expansion-select"),
  toSearchBtn: document.getElementById("to-search"),
  selectedExpansion: document.getElementById("selected-expansion"),
  cardnoSuffix: document.getElementById("cardno-suffix"),
  searchBtn: document.getElementById("search-btn"),
  backBtn: document.getElementById("back-btn"),
  searchMessage: document.getElementById("search-message"),
  resultCardno: document.getElementById("result-cardno"),
  cardImage: document.getElementById("card-image"),
  nameZh: document.getElementById("name-zh"),
  nameJa: document.getElementById("name-ja"),
  effectZh: document.getElementById("effect-zh"),
  effectJa: document.getElementById("effect-ja"),
  docModal: document.getElementById("doc-modal"),
  docTitle: document.getElementById("doc-title"),
  docContent: document.getElementById("doc-content"),
  docClose: document.getElementById("doc-close"),
  docButtons: document.querySelectorAll("[data-doc]")
};

const state = {
  rows: [],
  selectedExpansion: "",
  docs: new Map()
};

function normalizeNumericSuffix(input) {
  const digits = String(input || "").replace(/\D/g, "");
  if (!digits) return "";
  return String(Number(digits));
}

function suffixFromCardNo(cardno) {
  const m = String(cardno || "").match(/-(\d+)$/);
  return m ? String(Number(m[1])) : "";
}

function setMessage(text, isError = false) {
  ui.searchMessage.textContent = text;
  ui.searchMessage.style.color = isError ? "#a30023" : "#6b6253";
}

function showStepSearch() {
  ui.stepSearch.classList.remove("hidden");
  ui.result.classList.add("hidden");
  ui.selectedExpansion.textContent = `已选择: ${state.selectedExpansion}`;
  ui.cardnoSuffix.value = "";
  setMessage("请输入数字后缀进行查询。", false);
}

function renderResult(card) {
  ui.result.classList.remove("hidden");
  ui.resultCardno.textContent = `${card.cardno} (${card.expansion})`;
  ui.cardImage.src = card.imagePath;
  ui.cardImage.alt = card.jpName || card.cardno;
  ui.nameZh.textContent = card.zhName || "-";
  ui.nameJa.textContent = card.jpName || "-";
  ui.effectZh.textContent = card.effectZh || "(无文本)";
  ui.effectJa.textContent = card.effectJa || "(テキストなし)";
}

function closeDocModal() {
  ui.docModal.classList.add("hidden");
  ui.docContent.textContent = "";
}

async function openDocModal(docKey) {
  const doc = DOCS[docKey];
  if (!doc) return;

  ui.docTitle.textContent = doc.title;
  ui.docContent.textContent = "读取中...";
  ui.docModal.classList.remove("hidden");

  try {
    if (!state.docs.has(docKey)) {
      const res = await fetch(doc.path, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.docs.set(docKey, await res.text());
    }
    ui.docContent.textContent = state.docs.get(docKey);
  } catch (error) {
    ui.docContent.textContent = `读取失败: ${error.message}`;
  }
}

function findCard(expansion, suffixInput) {
  const normalized = normalizeNumericSuffix(suffixInput);
  if (!normalized) return null;

  return state.rows.find((row) => {
    if (row.expansion !== expansion) return false;
    const suffix = suffixFromCardNo(row.cardno);
    return suffix && suffix === normalized;
  }) || null;
}

async function loadData() {
  const res = await fetch(DATA_PATH, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`读取数据失败: ${res.status}`);
  }
  const data = await res.json();
  if (!Array.isArray(data)) {
    throw new Error("数据格式错误，预期为数组。");
  }
  state.rows = data;
}

function bindEvents() {
  ui.expansionSelect.addEventListener("change", () => {
    state.selectedExpansion = ui.expansionSelect.value;
    ui.toSearchBtn.disabled = !state.selectedExpansion;
  });

  ui.toSearchBtn.addEventListener("click", () => {
    if (!state.selectedExpansion) return;
    showStepSearch();
  });

  ui.backBtn.addEventListener("click", () => {
    ui.stepSearch.classList.add("hidden");
    ui.result.classList.add("hidden");
    ui.expansionSelect.focus();
  });

  ui.searchBtn.addEventListener("click", () => {
    const card = findCard(state.selectedExpansion, ui.cardnoSuffix.value);
    if (!card) {
      setMessage("未找到对应卡牌。请检查后缀数字和 expansion。", true);
      ui.result.classList.add("hidden");
      return;
    }

    setMessage("查询成功。", false);
    renderResult(card);
  });

  ui.cardnoSuffix.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      ui.searchBtn.click();
    }
  });

  ui.docButtons.forEach((button) => {
    button.addEventListener("click", () => openDocModal(button.dataset.doc));
  });

  ui.docClose.addEventListener("click", closeDocModal);
  ui.docModal.addEventListener("click", (e) => {
    if (e.target === ui.docModal) closeDocModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !ui.docModal.classList.contains("hidden")) {
      closeDocModal();
    }
  });
}

(async function main() {
  try {
    await loadData();
    bindEvents();
    setMessage("数据加载完成。", false);
  } catch (error) {
    setMessage(`初始化失败: ${error.message}`, true);
    ui.toSearchBtn.disabled = true;
    ui.searchBtn.disabled = true;
  }
})();
