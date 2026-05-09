const DATA_PATH = "downloads/mtg/mtg_cards.json";
const HISTORY_STORAGE_KEY = "mtg-card-query-history";
const MAX_HISTORY_ITEMS = 80;
const ALL_MAIN_DECKS = "__all_main_decks__";
const RESOURCE_DOCS = {
  terms: {
    title: "术语查阅",
    path: "docs/mtg-terminology.md"
  },
  rules: {
    title: "游戏基本规则查阅",
    path: "docs/mtg-rules.md"
  }
};

const ui = {
  stepDeck: document.getElementById("step-deck"),
  stepSearch: document.getElementById("step-search"),
  result: document.getElementById("result"),
  deckSelect: document.getElementById("deck-select"),
  toSearchBtn: document.getElementById("to-search"),
  selectedDeck: document.getElementById("selected-deck"),
  cardQuery: document.getElementById("card-query"),
  searchBtn: document.getElementById("search-btn"),
  showAllBtn: document.getElementById("show-all-btn"),
  backBtn: document.getElementById("back-btn"),
  searchMessage: document.getElementById("search-message"),
  resultsPanel: document.getElementById("results-panel"),
  resultsCount: document.getElementById("results-count"),
  resultsList: document.getElementById("results-list"),
  statsDecks: document.getElementById("stats-decks"),
  statsImages: document.getElementById("stats-images"),
  statsTranslations: document.getElementById("stats-translations"),
  resultTitle: document.getElementById("result-title"),
  resultSubtitle: document.getElementById("result-subtitle"),
  historyPrev: document.getElementById("history-prev"),
  historyNext: document.getElementById("history-next"),
  historyTop: document.getElementById("history-top"),
  historyStatus: document.getElementById("history-status"),
  historyPanel: document.getElementById("history-panel"),
  historyList: document.getElementById("history-list"),
  historyClear: document.getElementById("history-clear"),
  cardImage: document.getElementById("card-image"),
  metaDeck: document.getElementById("meta-deck"),
  metaSets: document.getElementById("meta-sets"),
  metaNumbers: document.getElementById("meta-numbers"),
  translationSource: document.getElementById("translation-source"),
  enName: document.getElementById("en-name"),
  enTypeLine: document.getElementById("en-type-line"),
  enText: document.getElementById("en-text"),
  zhName: document.getElementById("zh-name"),
  zhTypeLine: document.getElementById("zh-type-line"),
  zhText: document.getElementById("zh-text"),
  resourceButtons: document.querySelectorAll("[data-resource]"),
  resourceModal: document.getElementById("resource-modal"),
  resourceModalTitle: document.getElementById("resource-modal-title"),
  resourceModalContent: document.getElementById("resource-modal-content"),
  resourceModalClose: document.getElementById("resource-modal-close")
};

const state = {
  manifest: null,
  groups: [],
  cards: [],
  deckOrder: new Map(),
  selectedDeck: ALL_MAIN_DECKS,
  activeCard: null,
  searchResults: [],
  history: [],
  historyIndex: -1,
  resourceCache: new Map()
};

function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function setMessage(text, isError = false) {
  ui.searchMessage.textContent = text;
  ui.searchMessage.style.color = isError ? "#a30023" : "#5d6872";
}

function getDeckLabel(value = state.selectedDeck) {
  if (value === ALL_MAIN_DECKS) return "全部主牌组";
  const group = state.groups.find((item) => item.name === value);
  if (!group) return value || "";
  return group.type === "token" ? `${group.name} / 衍生物` : group.name;
}

function compareCards(a, b) {
  const deckA = state.deckOrder.get(a.deck) ?? 999;
  const deckB = state.deckOrder.get(b.deck) ?? 999;
  if (deckA !== deckB) return deckA - deckB;
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
}

function getFilteredCards() {
  if (state.selectedDeck === ALL_MAIN_DECKS) {
    return state.cards.filter((card) => card.groupType === "deck").sort(compareCards);
  }
  return state.cards.filter((card) => card.deck === state.selectedDeck).sort(compareCards);
}

function findCardById(id) {
  return state.cards.find((card) => card.id === id) || null;
}

function getCardSearchText(card) {
  if (card.searchText) return card.searchText;
  const imageText = (card.images || [])
    .map((image) => [image.fileName, image.variantLabel, image.setCode, image.collectorNumber].filter(Boolean).join(" "))
    .join(" ");
  return normalizeSearchText([
    card.name,
    card.deck,
    (card.setCodes || []).join(" "),
    (card.collectorNumbers || []).join(" "),
    imageText
  ].join(" "));
}

function searchCards(query, includeEmpty = false) {
  const normalized = normalizeSearchText(query);
  const cards = getFilteredCards();
  if (!normalized) return includeEmpty ? cards : [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  return cards
    .filter((card) => {
      const haystack = getCardSearchText(card);
      return tokens.every((token) => haystack.includes(token));
    })
    .sort((a, b) => {
      const aName = normalizeSearchText(a.name);
      const bName = normalizeSearchText(b.name);
      const aExact = aName === normalized ? 0 : aName.startsWith(normalized) ? 1 : 2;
      const bExact = bName === normalized ? 0 : bName.startsWith(normalized) ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      return compareCards(a, b);
    });
}

function loadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return;

    const seen = new Set();
    state.history = parsed
      .filter((id) => typeof id === "string" && findCardById(id))
      .filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .slice(-MAX_HISTORY_ITEMS);
    state.historyIndex = state.history.length - 1;
  } catch {
    state.history = [];
    state.historyIndex = -1;
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state.history));
  } catch {
    // localStorage may be unavailable in restricted browser modes.
  }
}

function getTranslationText(card) {
  const translation = card.translation || {};
  return {
    zhName: translation.zh?.name || "",
    zhTypeLine: translation.zh?.typeLine || "",
    zhText: translation.zh?.text || ""
  };
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInlineMarkdown(value) {
  return escapeHtml(value).replace(/`([^`]+)`/g, "<code>$1</code>");
}

function closeMarkdownList(output, listType) {
  if (!listType) return "";
  output.push(`</${listType}>`);
  return "";
}

function renderMarkdownTable(rows) {
  const normalizedRows = rows
    .filter((row) => !/^\|\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/u.test(row))
    .map((row) => row.replace(/^\||\|$/g, "").split("|").map((cell) => renderInlineMarkdown(cell.trim())));
  if (!normalizedRows.length) return "";

  const [head, ...body] = normalizedRows;
  const headHtml = head.map((cell) => `<th>${cell}</th>`).join("");
  const bodyHtml = body
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;
}

function markdownToHtml(markdown) {
  const output = [];
  const lines = String(markdown || "").split(/\r?\n/u);
  let listType = "";

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      listType = closeMarkdownList(output, listType);
      continue;
    }

    if (/^\|.+\|$/u.test(trimmed)) {
      listType = closeMarkdownList(output, listType);
      const rows = [];
      while (index < lines.length && /^\|.+\|$/u.test(lines[index].trim())) {
        rows.push(lines[index].trim());
        index += 1;
      }
      index -= 1;
      output.push(renderMarkdownTable(rows));
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/u);
    if (heading) {
      listType = closeMarkdownList(output, listType);
      const level = heading[1].length + 1;
      output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const bullet = trimmed.match(/^-\s+(.+)$/u);
    if (bullet) {
      if (listType !== "ul") {
        listType = closeMarkdownList(output, listType);
        output.push("<ul>");
        listType = "ul";
      }
      output.push(`<li>${renderInlineMarkdown(bullet[1])}</li>`);
      continue;
    }

    const numbered = trimmed.match(/^\d+\.\s+(.+)$/u);
    if (numbered) {
      if (listType !== "ol") {
        listType = closeMarkdownList(output, listType);
        output.push("<ol>");
        listType = "ol";
      }
      output.push(`<li>${renderInlineMarkdown(numbered[1])}</li>`);
      continue;
    }

    listType = closeMarkdownList(output, listType);
    output.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
  }

  closeMarkdownList(output, listType);
  return `<div class="doc-body">${output.join("\n")}</div>`;
}

async function fetchUtf8Text(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  return new TextDecoder("utf-8").decode(buffer);
}

async function openResourceModal(resourceKey) {
  const doc = RESOURCE_DOCS[resourceKey];
  if (!doc) return;

  ui.resourceModalTitle.textContent = doc.title;
  ui.resourceModalContent.innerHTML = '<p class="modal-loading">读取中...</p>';
  ui.resourceModal.classList.remove("hidden");
  ui.resourceModalClose.focus();

  try {
    if (!state.resourceCache.has(resourceKey)) {
      state.resourceCache.set(resourceKey, await fetchUtf8Text(doc.path));
    }
    ui.resourceModalContent.innerHTML = markdownToHtml(state.resourceCache.get(resourceKey));
  } catch (error) {
    ui.resourceModalContent.innerHTML = `<p class="modal-error">读取失败：${escapeHtml(error.message)}</p>`;
  }
}

function closeResourceModal() {
  ui.resourceModal.classList.add("hidden");
  ui.resourceModalContent.innerHTML = "";
}

function pushHistory(card) {
  if (!card?.id) return;

  if (state.history[state.history.length - 1] === card.id) {
    state.historyIndex = state.history.length - 1;
    saveHistory();
    return;
  }

  state.history = state.history.filter((id) => id !== card.id);
  state.history.push(card.id);
  if (state.history.length > MAX_HISTORY_ITEMS) {
    state.history = state.history.slice(-MAX_HISTORY_ITEMS);
  }
  state.historyIndex = state.history.length - 1;
  saveHistory();
}

function showStepSearch() {
  ui.stepSearch.classList.remove("hidden");
  ui.selectedDeck.textContent = `当前范围: ${getDeckLabel()}`;
  ui.cardQuery.value = "";
  state.searchResults = [];
  renderSearchResults([]);
  setMessage("数据已加载。", false);
  ui.cardQuery.focus();
}

function renderSearchResults(cards) {
  if (!cards.length) {
    ui.resultsPanel.classList.add("hidden");
    ui.resultsList.innerHTML = "";
    ui.resultsCount.textContent = "";
    return;
  }

  ui.resultsPanel.classList.remove("hidden");
  ui.resultsCount.textContent = `${cards.length} 项`;
  ui.resultsList.innerHTML = "";

  cards.forEach((card) => {
    const translation = getTranslationText(card);
    const button = document.createElement("button");
    button.type = "button";
    button.className = `result-item${state.activeCard?.id === card.id ? " active" : ""}`;

    const textWrap = document.createElement("span");
    const name = document.createElement("strong");
    const meta = document.createElement("small");
    name.textContent = card.name;
    meta.textContent = `${card.deck} · ${translation.zhName || "无中文译文"}`;
    textWrap.append(name, meta);
    button.append(textWrap);
    button.addEventListener("click", () => selectCard(card, true));
    ui.resultsList.appendChild(button);
  });
}

function renderActiveCard() {
  const card = state.activeCard;
  if (!card) return;

  const image = card.images[0];
  const translation = card.translation || {};
  const zh = getTranslationText(card);
  const sourceParts = [];
  if (translation.status === "candidate") {
    sourceParts.push(`候选来源: ${translation.source || "unknown"} ${translation.lang || ""}`.trim());
    if (translation.sourceSet) sourceParts.push(`${translation.sourceSet.toUpperCase()} ${translation.sourceCollectorNumber}`);
  } else {
    sourceParts.push(`缺少中文候选: ${translation.missingReason || "未找到中文印刷"}`);
  }
  if (translation.review?.status === "confirmed") {
    sourceParts.push("术语审核: 已完成");
  }

  ui.result.classList.remove("hidden");
  ui.resultTitle.textContent = card.name;
  ui.resultSubtitle.textContent = `${card.deck}${card.groupType === "token" ? " · 衍生物" : ""}`;
  ui.cardImage.src = image.path;
  ui.cardImage.alt = `${card.name} 卡图`;
  ui.metaDeck.textContent = card.deck;
  ui.metaSets.textContent = (card.setCodes || []).join(", ") || "-";
  ui.metaNumbers.textContent = (card.collectorNumbers || []).join(", ") || "-";
  ui.translationSource.textContent = sourceParts.join(" · ");
  ui.enName.value = translation.english?.name || card.name;
  ui.enTypeLine.value = translation.english?.typeLine || "";
  ui.enText.textContent = translation.english?.text || "(无英文规则文本)";
  ui.zhName.value = zh.zhName;
  ui.zhTypeLine.value = zh.zhTypeLine;
  ui.zhText.textContent = zh.zhText || "(无中文规则文本)";
  renderHistory();
  renderSearchResults(state.searchResults);
}

function selectCard(card, shouldPushHistory) {
  state.activeCard = card;
  if (shouldPushHistory) pushHistory(card);
  renderActiveCard();
}

function showHistoryAt(index) {
  if (index < 0 || index >= state.history.length) return;
  const card = findCardById(state.history[index]);
  if (!card) return;

  state.historyIndex = index;
  state.selectedDeck = card.groupType === "token" ? card.deck : ALL_MAIN_DECKS;
  ui.deckSelect.value = state.selectedDeck;
  ui.stepSearch.classList.remove("hidden");
  ui.selectedDeck.textContent = `当前范围: ${getDeckLabel()}`;
  ui.cardQuery.value = card.name;
  state.searchResults = [card];
  renderSearchResults(state.searchResults);
  setMessage("已切换查询记录。", false);
  selectCard(card, false);
}

function showHistoryTop() {
  showHistoryAt(state.history.length - 1);
}

function clearHistory() {
  state.history = [];
  state.historyIndex = -1;
  saveHistory();
  renderHistory();
}

function renderHistory() {
  const total = state.history.length;
  const hasHistory = total > 0;
  const atTop = hasHistory && state.historyIndex === total - 1;
  const card = hasHistory ? findCardById(state.history[state.historyIndex]) : null;

  ui.historyPrev.disabled = !hasHistory || state.historyIndex <= 0;
  ui.historyNext.disabled = !hasHistory || state.historyIndex >= total - 1;
  ui.historyTop.disabled = !hasHistory || atTop;
  ui.historyClear.disabled = !hasHistory;

  if (!hasHistory || !card) {
    ui.historyStatus.textContent = "查询记录为空。";
    ui.historyPanel.classList.add("hidden");
    ui.historyList.innerHTML = "";
    return;
  }

  ui.historyStatus.textContent = `记录 ${state.historyIndex + 1} / ${total}${atTop ? " · 栈顶" : ""}`;
  ui.historyPanel.classList.remove("hidden");
  ui.historyList.innerHTML = "";

  state.history.forEach((id, index) => {
    const itemCard = findCardById(id);
    if (!itemCard) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `history-item${index === state.historyIndex ? " active" : ""}`;
    button.textContent = `${itemCard.name} · ${itemCard.deck}`;
    button.addEventListener("click", () => showHistoryAt(index));
    ui.historyList.appendChild(button);
  });
}

function runSearch(includeEmpty = false) {
  const results = searchCards(ui.cardQuery.value, includeEmpty);
  state.searchResults = results;
  renderSearchResults(results);

  if (!results.length) {
    setMessage("未找到对应卡牌。", true);
    return;
  }

  setMessage(`找到 ${results.length} 张卡牌。`, false);
  if (results.length === 1) {
    selectCard(results[0], true);
  }
}

function populateDeckSelect() {
  ui.deckSelect.innerHTML = "";
  const allOption = document.createElement("option");
  allOption.value = ALL_MAIN_DECKS;
  allOption.textContent = "全部主牌组";
  ui.deckSelect.appendChild(allOption);

  state.groups.forEach((group) => {
    const option = document.createElement("option");
    option.value = group.name;
    option.textContent = group.type === "token" ? `${group.name} / 衍生物` : group.name;
    ui.deckSelect.appendChild(option);
  });

  ui.deckSelect.value = state.selectedDeck;
  ui.toSearchBtn.disabled = false;
}

async function loadData() {
  const res = await fetch(DATA_PATH, { cache: "no-store" });
  if (!res.ok) throw new Error(`读取数据失败: ${res.status}`);

  const data = await res.json();
  if (!data || !Array.isArray(data.cards) || !Array.isArray(data.groups)) {
    throw new Error("数据格式错误，预期为 MTG manifest。");
  }

  state.manifest = data;
  state.groups = data.groups;
  state.cards = data.cards;
  state.deckOrder = new Map(state.groups.map((group, index) => [group.name, index]));

  const mainDeckCount = state.groups.filter((group) => group.type === "deck").length;
  ui.statsDecks.textContent = `${mainDeckCount} 套牌组`;
  ui.statsImages.textContent = `${data.totals?.cardCount || state.cards.length} 张卡`;

  populateDeckSelect();
  loadHistory();
  renderTranslationStats();
}

function renderTranslationStats() {
  const candidateCount = state.cards.filter((card) => card.translation?.status === "candidate").length;
  const missingCount = state.cards.filter((card) => card.translation?.status !== "candidate").length;
  const reviewedCount = state.cards.filter((card) => card.translation?.review?.status === "confirmed").length;
  ui.statsTranslations.textContent = `译文 ${candidateCount} 条 / ${missingCount} 缺失 / ${reviewedCount} 已审核`;
}

function bindEvents() {
  ui.deckSelect.addEventListener("change", () => {
    state.selectedDeck = ui.deckSelect.value;
    ui.toSearchBtn.disabled = !state.selectedDeck;
    if (!ui.stepSearch.classList.contains("hidden")) {
      ui.selectedDeck.textContent = `当前范围: ${getDeckLabel()}`;
      state.searchResults = [];
      renderSearchResults([]);
      setMessage("已切换搜索范围。", false);
    }
  });

  ui.toSearchBtn.addEventListener("click", () => {
    if (!state.selectedDeck) return;
    showStepSearch();
  });

  ui.backBtn.addEventListener("click", () => {
    ui.stepSearch.classList.add("hidden");
    ui.result.classList.add("hidden");
    ui.deckSelect.focus();
  });

  ui.searchBtn.addEventListener("click", () => runSearch(false));
  ui.showAllBtn.addEventListener("click", () => runSearch(true));

  ui.cardQuery.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runSearch(false);
  });

  ui.resourceButtons.forEach((button) => {
    button.addEventListener("click", () => openResourceModal(button.dataset.resource));
  });
  ui.resourceModalClose.addEventListener("click", closeResourceModal);
  ui.resourceModal.addEventListener("click", (event) => {
    if (event.target === ui.resourceModal) closeResourceModal();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !ui.resourceModal.classList.contains("hidden")) {
      closeResourceModal();
    }
  });
  ui.historyPrev.addEventListener("click", () => showHistoryAt(state.historyIndex - 1));
  ui.historyNext.addEventListener("click", () => showHistoryAt(state.historyIndex + 1));
  ui.historyTop.addEventListener("click", showHistoryTop);
  ui.historyClear.addEventListener("click", clearHistory);
}

(async function main() {
  try {
    await loadData();
    bindEvents();
    if (state.history.length) {
      showHistoryTop();
    } else {
      setMessage("数据加载完成。", false);
    }
  } catch (error) {
    setMessage(`初始化失败: ${error.message}`, true);
    ui.statsDecks.textContent = "读取失败";
    ui.toSearchBtn.disabled = true;
    ui.searchBtn.disabled = true;
    ui.showAllBtn.disabled = true;
  }
})();
