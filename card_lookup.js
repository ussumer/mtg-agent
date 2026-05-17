const DATA_PATH = "downloads/mtg/mtg_cards.json";
const HISTORY_STORAGE_KEY = "mtg-card-query-history";
const AI_CONFIG_STORAGE_KEY = "mtg-card-ai-config";
const MAX_HISTORY_ITEMS = 80;
const ALL_MAIN_DECKS = "__all_main_decks__";
const DEFAULT_AI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_AI_MODEL = "gpt-4o-mini";
const SCRYFALL_API_BASE_URL = "https://api.scryfall.com";
const DEFAULT_SEARCH_BASE_URL = "https://api.tavily.com/search";
const DEFAULT_SEARCH_MAX_RESULTS = 5;
const OFFICIAL_SEARCH_DOMAINS = ["scryfall.com", "gatherer.wizards.com", "magic.wizards.com"];
const RULE_SEARCH_DOMAINS = [
  "scryfall.com",
  "gatherer.wizards.com",
  "magic.wizards.com",
  "mtg.fandom.com",
  "mtg.wiki",
  "mtg.stackexchange.com",
  "boardgames.stackexchange.com",
  "reddit.com"
];
const SEARCH_RESULT_CONTENT_LIMIT = 1200;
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
  aiCardContext: document.getElementById("ai-card-context"),
  aiReferenceList: document.getElementById("ai-reference-list"),
  aiAddCardBtn: document.getElementById("ai-add-card-btn"),
  aiClearRefsBtn: document.getElementById("ai-clear-refs-btn"),
  aiBaseUrl: document.getElementById("ai-base-url"),
  aiModel: document.getElementById("ai-model"),
  aiApiKey: document.getElementById("ai-api-key"),
  aiSaveKey: document.getElementById("ai-save-key"),
  aiWebMode: document.getElementById("ai-web-mode"),
  aiSearchBaseUrl: document.getElementById("ai-search-base-url"),
  aiSearchApiKey: document.getElementById("ai-search-api-key"),
  aiSearchMaxResults: document.getElementById("ai-search-max-results"),
  aiSaveSearchKey: document.getElementById("ai-save-search-key"),
  aiMessages: document.getElementById("ai-messages"),
  aiQuestion: document.getElementById("ai-question"),
  aiAskBtn: document.getElementById("ai-ask-btn"),
  aiClearBtn: document.getElementById("ai-clear-btn"),
  aiStatus: document.getElementById("ai-status"),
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
  resourceCache: new Map(),
  aiReferences: [],
  aiMessages: []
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

function loadAiConfig() {
  let config = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(AI_CONFIG_STORAGE_KEY) || "{}");
    config = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    config = {};
  }

  ui.aiBaseUrl.value = typeof config.baseUrl === "string" && config.baseUrl ? config.baseUrl : DEFAULT_AI_BASE_URL;
  ui.aiModel.value = typeof config.model === "string" && config.model ? config.model : DEFAULT_AI_MODEL;
  ui.aiWebMode.value = ["builtin", "external", "off"].includes(config.webMode)
    ? config.webMode
    : config.webCheck === false ? "off" : "builtin";
  ui.aiSearchBaseUrl.value = typeof config.searchBaseUrl === "string" && config.searchBaseUrl
    ? config.searchBaseUrl
    : DEFAULT_SEARCH_BASE_URL;
  const savedSearchMaxResults = Number(config.searchMaxResults);
  ui.aiSearchMaxResults.value = Number.isFinite(savedSearchMaxResults)
    ? String(Math.max(1, Math.min(10, Math.round(savedSearchMaxResults))))
    : String(DEFAULT_SEARCH_MAX_RESULTS);
  ui.aiSaveKey.checked = Boolean(config.saveKey);
  ui.aiApiKey.value = config.saveKey && typeof config.apiKey === "string" ? config.apiKey : "";
  ui.aiSaveSearchKey.checked = Boolean(config.saveSearchKey);
  ui.aiSearchApiKey.value = config.saveSearchKey && typeof config.searchApiKey === "string" ? config.searchApiKey : "";
}

function saveAiConfig() {
  const config = {
    baseUrl: ui.aiBaseUrl.value.trim() || DEFAULT_AI_BASE_URL,
    model: ui.aiModel.value.trim() || DEFAULT_AI_MODEL,
    webMode: ui.aiWebMode.value,
    searchBaseUrl: ui.aiSearchBaseUrl.value.trim() || DEFAULT_SEARCH_BASE_URL,
    searchMaxResults: getSearchMaxResults(),
    saveKey: ui.aiSaveKey.checked,
    saveSearchKey: ui.aiSaveSearchKey.checked
  };
  if (ui.aiSaveKey.checked) {
    config.apiKey = ui.aiApiKey.value.trim();
  }
  if (ui.aiSaveSearchKey.checked) {
    config.searchApiKey = ui.aiSearchApiKey.value.trim();
  }

  try {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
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

function getCardContext(card) {
  const translation = card.translation || {};
  const zh = getTranslationText(card);
  return [
    `当前引用卡牌：${card.name}`,
    `牌组：${card.deck}`,
    `系列：${(card.setCodes || []).join(", ") || "-"}`,
    `编号：${(card.collectorNumbers || []).join(", ") || "-"}`,
    "",
    "英文名称：",
    translation.english?.name || card.name,
    "英文类型：",
    translation.english?.typeLine || "",
    "英文规则文本：",
    translation.english?.text || "(无英文规则文本)",
    "",
    "中文译名：",
    zh.zhName || "",
    "中文类型：",
    zh.zhTypeLine || "",
    "中文规则文本：",
    zh.zhText || "(无中文规则文本)"
  ].join("\n");
}

function normalizeBaseUrl(value) {
  return (value || DEFAULT_AI_BASE_URL).trim().replace(/\/+$/u, "");
}

function normalizeSearchUrl(value) {
  return (value || DEFAULT_SEARCH_BASE_URL).trim();
}

function getSearchMaxResults() {
  const value = Number(ui.aiSearchMaxResults.value);
  if (!Number.isFinite(value)) return DEFAULT_SEARCH_MAX_RESULTS;
  return Math.max(1, Math.min(10, Math.round(value)));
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
  return escapeHtml(value)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>");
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

function addAiReference(card = state.activeCard) {
  if (!card) {
    ui.aiStatus.textContent = "请先选择一张卡。";
    return;
  }
  if (!state.aiReferences.some((item) => item.id === card.id)) {
    state.aiReferences.push(card);
  }
  renderAiReferences();
  ui.aiStatus.textContent = `已引用：${card.name}`;
}

function removeAiReference(cardId) {
  state.aiReferences = state.aiReferences.filter((card) => card.id !== cardId);
  renderAiReferences();
}

function clearAiReferences() {
  state.aiReferences = [];
  renderAiReferences();
  ui.aiStatus.textContent = "引用已清空。";
}

function renderAiReferences() {
  const count = state.aiReferences.length;
  ui.aiCardContext.textContent = count ? `已引用 ${count} 张卡。` : "未引用卡牌。";
  ui.aiReferenceList.innerHTML = "";

  if (!count) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "切到想询问的卡后点“引用当前卡”，可累计引用多张卡。";
    ui.aiReferenceList.appendChild(empty);
    return;
  }

  state.aiReferences.forEach((card) => {
    const item = document.createElement("div");
    item.className = "ai-reference-item";
    const text = document.createElement("span");
    const zh = getTranslationText(card);
    text.textContent = `${card.name}${zh.zhName ? ` / ${zh.zhName}` : ""} · ${card.deck}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary compact";
    remove.textContent = "移除";
    remove.addEventListener("click", () => removeAiReference(card.id));
    item.append(text, remove);
    ui.aiReferenceList.appendChild(item);
  });
}

function renderAiMessages() {
  ui.aiMessages.innerHTML = "";
  if (!state.aiMessages.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "还没有提问。可以直接问规则；引用列表中的卡牌会作为额外上下文发送给模型。";
    ui.aiMessages.appendChild(empty);
    return;
  }

  state.aiMessages.forEach((message) => {
    const item = document.createElement("div");
    item.className = `ai-message ${message.role === "user" ? "user" : "assistant"}`;
    const label = document.createElement("strong");
    label.textContent = message.role === "user" ? "你" : "AI";
    const body = document.createElement("div");
    body.innerHTML = markdownToHtml(message.content);
    item.append(label, body);
    ui.aiMessages.appendChild(item);
  });
  ui.aiMessages.scrollTop = ui.aiMessages.scrollHeight;
}

function buildAiSystemPrompt() {
  const webInstruction = {
    builtin: "如果你的运行环境支持内置联网检索，请优先核验官方来源（Wizards/MTG 官方规则、Scryfall、Gatherer）以及可靠社区讨论；回答中列出实际使用的来源链接。若你不能联网，不要假装查过资料，要明确说明只能基于当前卡面与已有规则知识回答。",
    external: "你会收到外接搜索接口返回的网页资料。请优先使用这些搜索结果和当前卡面信息回答；如果搜索结果不足或来源不相关，要明确说明未核到可靠来源。引用结论时尽量带上搜索结果中的 URL。",
    off: "不要声称联网检索；只基于用户问题、引用卡牌的牌面信息与已有规则知识回答。"
  }[ui.aiWebMode.value] || "";

  return [
    "你是一个 Magic: The Gathering 规则与牌效问答助手。",
    "使用中文回答，重点解释实际对局中如何处理卡面文字、触发时机、目标、结算、合法性、常见互动和容易误解的点。",
    "如果问题信息不足，先说明假设；不要编造不存在的规则或来源。",
    "如果用户询问译文、译名、中文牌面或是否符合官方标准，必须先列出查到的官方/准官方来源文本，再逐项对照当前引用卡译文。若搜索结果没有 Scryfall、Gatherer 或 Wizards 等相关页面，不要凭常见译法下结论，只能说明未核到可靠来源。",
    "同一 oracle_id 可能存在多个中文印刷版本；如果当前译文与任一 Scryfall 简中/繁中印刷一致，应说明它对应哪个版本，而不是判为不标准。括注、提示文字、类别栏格式等差异也必须先以对应印刷文本为准。",
    webInstruction
  ].join("\n");
}

function buildAiMessages(question, searchContext = "") {
  const historySource = state.aiMessages.slice(-8);
  const lastHistoryMessage = historySource[historySource.length - 1];
  if (lastHistoryMessage?.role === "user" && lastHistoryMessage.content === question) {
    historySource.pop();
  }
  const history = historySource.map((message) => ({
    role: message.role,
    content: message.content
  }));
  const referenceContext = state.aiReferences.length
    ? state.aiReferences.map((card, index) => `【引用 ${index + 1}】\n${getCardContext(card)}`).join("\n\n")
    : "【引用卡牌】\n当前没有引用卡牌。请把用户问题作为一般 MTG 规则、牌效或译文问题处理；如果用户提到具体卡名但没有牌面文本，优先依据联网/搜索结果核验，并说明来源不足时的限制。";
  const contextInstruction = state.aiReferences.length
    ? "请引用上面的多张卡牌信息回答后续问题。"
    : "当前没有引用卡牌；请直接回答用户问题，不要假装看到了未提供的卡面。";
  return [
    { role: "system", content: buildAiSystemPrompt() },
    {
      role: "user",
      content: [
        referenceContext,
        searchContext ? `\n【外接搜索结果】\n${searchContext}` : "",
        "",
        contextInstruction
      ].join("\n")
    },
    ...history,
    { role: "user", content: question }
  ];
}

function extractAiText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (Array.isArray(content)) {
    return content
      .map((part) => typeof part === "string" ? part : part?.text || "")
      .join("")
      .trim();
  }
  return String(content || "").trim();
}

function getUniqueValues(values) {
  return [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];
}

function quoteSearchPhrase(value) {
  return `"${String(value || "").replace(/"/g, "").trim()}"`;
}

function detectSearchIntent(question) {
  const text = String(question || "");
  if (/(翻译|译文|译名|译法|中文|简中|繁中|官方|标准|规范|术语|牌名|类别栏|官网|搜搜|scryfall|gatherer|oracle|translation|translate|translated|localized|localization|locale|type line)/iu.test(text)) {
    return "translation";
  }
  if (/(规则|卡效|互动|结算|触发|目标|回应|堆叠|优先权|合法|攻|阻挡|ruling|rules|interaction|trigger|resolve|target|stack|priority|attack|block)/iu.test(text)) {
    return "rules";
  }
  return "general";
}

function getReferencedEnglishNames() {
  return getUniqueValues(state.aiReferences.map((card) => card.translation?.english?.name || card.name));
}

function getCardEnglishName(card) {
  return card.translation?.english?.name || card.name;
}

function getReferencedChineseNames() {
  return getUniqueValues(state.aiReferences.map((card) => getTranslationText(card).zhName));
}

function buildExternalSearchTask(question) {
  const intent = detectSearchIntent(question);
  const englishNames = getReferencedEnglishNames();
  const chineseNames = getReferencedChineseNames();
  const quotedEnglishNames = englishNames.map(quoteSearchPhrase).join(" ");
  const looseChineseNames = chineseNames.join(" ");

  if (intent === "translation") {
    return {
      intent,
      label: "译文核验",
      query: [
        quotedEnglishNames,
        looseChineseNames,
        "Magic The Gathering official Chinese translation zh-Hans zh-Hant Scryfall Gatherer Wizards card text"
      ].filter(Boolean).join(" "),
      includeDomains: OFFICIAL_SEARCH_DOMAINS,
      exactMatch: englishNames.length === 1
    };
  }

  if (intent === "rules") {
    return {
      intent,
      label: "规则与社区核验",
      query: [
        quotedEnglishNames,
        "Magic The Gathering official rulings rules community discussion",
        question
      ].filter(Boolean).join(" "),
      includeDomains: RULE_SEARCH_DOMAINS,
      exactMatch: englishNames.length === 1
    };
  }

  return {
    intent,
    label: "通用核验",
    query: [
      quotedEnglishNames,
      "Magic The Gathering",
      question
    ].filter(Boolean).join(" "),
    includeDomains: RULE_SEARCH_DOMAINS,
    exactMatch: englishNames.length === 1
  };
}

async function fetchScryfallJson(url) {
  const response = await fetch(url, {
    headers: {
      "Accept": "application/json"
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.details || data?.message || `HTTP ${response.status}`;
    throw new Error(message);
  }
  return data;
}

function getScryfallDisplayName(card) {
  if (Array.isArray(card.card_faces) && card.card_faces.length) {
    return card.card_faces.map((face) => face.printed_name || face.name).join(" // ");
  }
  return card.printed_name || card.name || "-";
}

function getScryfallTypeLine(card) {
  if (Array.isArray(card.card_faces) && card.card_faces.length) {
    return card.card_faces.map((face) => face.printed_type_line || face.type_line || "-").join(" // ");
  }
  return card.printed_type_line || card.type_line || "-";
}

function getScryfallRulesText(card) {
  if (Array.isArray(card.card_faces) && card.card_faces.length) {
    return card.card_faces
      .map((face) => [
        face.printed_name || face.name,
        face.printed_text || face.oracle_text || "(无规则文本)"
      ].filter(Boolean).join("\n"))
      .join("\n\n");
  }
  return card.printed_text || card.oracle_text || "(无规则文本)";
}

function formatScryfallCard(card) {
  return [
    `语言：${card.lang || "-"}`,
    `牌名：${getScryfallDisplayName(card)}`,
    `英文名：${card.name || "-"}`,
    `系列/编号：${card.set ? card.set.toUpperCase() : "-"} ${card.collector_number || "-"}`,
    `类别栏：${getScryfallTypeLine(card)}`,
    `规则文本：${getScryfallRulesText(card)}`,
    card.scryfall_uri ? `Scryfall：${card.scryfall_uri}` : "",
    card.related_uris?.gatherer ? `Gatherer：${card.related_uris.gatherer}` : ""
  ].filter(Boolean).join("\n");
}

function formatScryfallRulings(data) {
  const rulings = Array.isArray(data?.data) ? data.data : [];
  if (!rulings.length) return "未找到官方 rulings。";
  return rulings.slice(0, 8).map((ruling, index) => [
    `Ruling ${index + 1}`,
    `日期：${ruling.published_at || "-"}`,
    `来源：${ruling.source || "-"}`,
    `内容：${ruling.comment || "-"}`
  ].join("\n")).join("\n\n");
}

async function fetchScryfallCardContext(card, intent) {
  const name = getCardEnglishName(card);
  try {
    const exactUrl = `${SCRYFALL_API_BASE_URL}/cards/named?exact=${encodeURIComponent(name)}`;
    const exactCard = await fetchScryfallJson(exactUrl);
    const sections = [
      `【Scryfall 精确卡名：${name}】`,
      formatScryfallCard(exactCard)
    ];

    if (intent === "translation" && exactCard.oracle_id) {
      const query = `oracleid:${exactCard.oracle_id} lang:any`;
      const printsUrl = `${SCRYFALL_API_BASE_URL}/cards/search?order=released&unique=prints&q=${encodeURIComponent(query)}`;
      const prints = await fetchScryfallJson(printsUrl);
      const chinesePrints = (Array.isArray(prints.data) ? prints.data : [])
        .filter((print) => ["zhs", "zht"].includes(print.lang));
      sections.push("【Scryfall 中文印刷记录】");
      if (chinesePrints.length) {
        sections.push(chinesePrints.map(formatScryfallCard).join("\n\n"));
      } else {
        sections.push("未找到简中/繁中印刷记录。");
      }
    }

    if (intent === "rules" && exactCard.rulings_uri) {
      const rulings = await fetchScryfallJson(exactCard.rulings_uri);
      sections.push("【Scryfall 官方 rulings】");
      sections.push(formatScryfallRulings(rulings));
    }

    return sections.join("\n\n");
  } catch (error) {
    return `【Scryfall 直查失败：${name}】\n${error.message}`;
  }
}

async function runScryfallLookup(task) {
  if (!["translation", "rules"].includes(task.intent)) return "";
  if (!state.aiReferences.length) return "";
  const contexts = await Promise.all(state.aiReferences.map((card) => fetchScryfallCardContext(card, task.intent)));
  return [
    "【Scryfall 结构化直查】",
    "此部分直接调用 Scryfall API：精确英文卡名匹配；译文核验会额外查询同 oracle_id 的所有语言印刷并筛选简中/繁中。",
    contexts.join("\n\n---\n\n")
  ].filter(Boolean).join("\n\n");
}

function getSearchSourceType(url) {
  const value = String(url || "");
  if (/scryfall\.com|gatherer\.wizards\.com|magic\.wizards\.com/iu.test(value)) return "官方/准官方";
  if (/reddit\.com|stackexchange\.com/iu.test(value)) return "社区";
  if (/mtg\.fandom\.com|mtg\.wiki/iu.test(value)) return "资料站";
  return "其他";
}

function truncateSearchContent(value) {
  const text = String(value || "").replace(/\s+/gu, " ").trim();
  if (text.length <= SEARCH_RESULT_CONTENT_LIMIT) return text;
  return `${text.slice(0, SEARCH_RESULT_CONTENT_LIMIT)}...`;
}

function formatSearchResults(data, task) {
  const chunks = [];
  chunks.push(`检索意图：${task.label}`);
  chunks.push(`检索式：${data?.query || task.query}`);
  if (task.includeDomains?.length) {
    chunks.push(`来源限制：${task.includeDomains.join(", ")}`);
  }
  if (data?.answer) chunks.push(`摘要：${data.answer}`);
  const results = Array.isArray(data?.results) ? data.results : [];
  results.slice(0, getSearchMaxResults()).forEach((result, index) => {
    chunks.push([
      `结果 ${index + 1}`,
      `来源类型：${getSearchSourceType(result.url)}`,
      `标题：${result.title || "-"}`,
      `URL：${result.url || "-"}`,
      `内容：${truncateSearchContent(result.content || result.raw_content || "-")}`
    ].join("\n"));
  });
  return chunks.join("\n\n") || "外接搜索没有返回可用结果。";
}

async function runExternalSearch(question) {
  if (ui.aiWebMode.value !== "external") return "";

  const task = buildExternalSearchTask(question);
  const scryfallContext = await runScryfallLookup(task);
  const searchApiKey = ui.aiSearchApiKey.value.trim();
  if (!searchApiKey) {
    return [
      scryfallContext,
      "【Tavily 网页搜索】",
      "未填写搜索 API Key，已跳过 Tavily。"
    ].filter(Boolean).join("\n\n");
  }

  try {
    const response = await fetch(normalizeSearchUrl(ui.aiSearchBaseUrl.value), {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${searchApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        query: task.query,
        search_depth: "basic",
        include_answer: false,
        include_raw_content: false,
        max_results: getSearchMaxResults(),
        include_domains: task.includeDomains,
        exact_match: task.exactMatch
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data?.error?.message || data?.error || data?.message || data?.detail || `HTTP ${response.status}`;
      throw new Error(message);
    }
    return [
      scryfallContext,
      "【Tavily 网页搜索】",
      formatSearchResults(data, task)
    ].filter(Boolean).join("\n\n");
  } catch (error) {
    if (scryfallContext) {
      return [
        scryfallContext,
        "【Tavily 网页搜索失败】",
        error.message
      ].join("\n\n");
    }
    throw new Error(`外接搜索失败：${error.message}`);
  }
}

async function askAi() {
  const question = ui.aiQuestion.value.trim();
  if (!question) {
    ui.aiStatus.textContent = "请输入问题。";
    return;
  }

  const baseUrl = normalizeBaseUrl(ui.aiBaseUrl.value);
  const model = ui.aiModel.value.trim() || DEFAULT_AI_MODEL;
  const apiKey = ui.aiApiKey.value.trim();
  if (!apiKey) {
    ui.aiStatus.textContent = "请先填写 API Key。";
    return;
  }

  saveAiConfig();
  ui.aiAskBtn.disabled = true;
  ui.aiStatus.textContent = ui.aiWebMode.value === "external"
    ? "外接搜索中..."
    : state.aiReferences.length
      ? `请求中，引用 ${state.aiReferences.length} 张卡...`
      : "请求中...";
  state.aiMessages.push({ role: "user", content: question });
  renderAiMessages();
  ui.aiQuestion.value = "";

  try {
    const searchContext = await runExternalSearch(question);
    const requestMessages = buildAiMessages(question, searchContext);
    ui.aiStatus.textContent = "请求模型中...";
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: requestMessages,
        temperature: 0.2
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data?.error?.message || data?.message || `HTTP ${response.status}`;
      throw new Error(message);
    }

    const answer = extractAiText(data);
    state.aiMessages.push({
      role: "assistant",
      content: answer || "模型没有返回文本。"
    });
    ui.aiStatus.textContent = "已返回。";
  } catch (error) {
    state.aiMessages.push({
      role: "assistant",
      content: `请求失败：${error.message}\n\n如果这是浏览器 CORS 错误，请换用允许网页调用的 OpenAI-compatible 代理 Base URL，或使用允许浏览器调用的 Tavily-compatible 搜索代理。`
    });
    ui.aiStatus.textContent = "请求失败。";
  } finally {
    ui.aiAskBtn.disabled = false;
    renderAiMessages();
  }
}

function clearAiChat() {
  state.aiMessages = [];
  renderAiMessages();
  ui.aiStatus.textContent = "";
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
  loadAiConfig();
  loadHistory();
  renderAiReferences();
  renderAiMessages();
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

  ["change", "input"].forEach((eventName) => {
    ui.aiBaseUrl.addEventListener(eventName, saveAiConfig);
    ui.aiModel.addEventListener(eventName, saveAiConfig);
    ui.aiWebMode.addEventListener(eventName, saveAiConfig);
    ui.aiSearchBaseUrl.addEventListener(eventName, saveAiConfig);
    ui.aiSearchMaxResults.addEventListener(eventName, saveAiConfig);
    ui.aiSaveKey.addEventListener(eventName, saveAiConfig);
    ui.aiSaveSearchKey.addEventListener(eventName, saveAiConfig);
  });
  ui.aiApiKey.addEventListener("change", saveAiConfig);
  ui.aiSearchApiKey.addEventListener("change", saveAiConfig);
  ui.aiAddCardBtn.addEventListener("click", () => addAiReference());
  ui.aiClearRefsBtn.addEventListener("click", clearAiReferences);
  ui.aiAskBtn.addEventListener("click", askAi);
  ui.aiClearBtn.addEventListener("click", clearAiChat);
  ui.aiQuestion.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      askAi();
    }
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
