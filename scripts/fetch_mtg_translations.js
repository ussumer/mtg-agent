const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "downloads", "mtg", "mtg_cards.json");
const CACHE_PATH = path.join(ROOT, "downloads", "mtg", "scryfall-cache.json");
const SCRYFALL_API = "https://api.scryfall.com";
const REQUEST_DELAY_MS = 90;

const NAME_ALIASES = {
  "Soporific Springs": "Sink into Stupor // Soporific Springs",
  "Wear": "Wear // Tear",
  "Urza’s Saga": "Urza's Saga"
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeName(value) {
  return String(value || "").replace(/[’‘]/g, "'").trim();
}

function loadJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function saveJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function getFaceName(card, face) {
  const printedName = face.printed_name || "";
  if (printedName && printedName !== card.printed_name && printedName !== card.name) {
    return printedName;
  }
  return face.name || printedName || "";
}

function formatFaces(card, field) {
  if (!Array.isArray(card.card_faces) || !card.card_faces.length) return card[field] || "";
  return card.card_faces
    .map((face) => {
      const name = getFaceName(card, face);
      const typeLine = field === "type_line" ? face.printed_type_line || face.type_line || "" : "";
      const text = field === "oracle_text" ? face.printed_text || face.oracle_text || "" : "";
      if (field === "name") return name;
      return [name, typeLine || text].filter(Boolean).join("\n");
    })
    .filter(Boolean)
    .join("\n//\n");
}

function getCardName(card) {
  if (card.printed_name) return card.printed_name;
  return formatFaces(card, "name") || card.name || "";
}

function getTypeLine(card) {
  if (card.printed_type_line) return card.printed_type_line;
  return formatFaces(card, "type_line") || card.type_line || "";
}

function getRulesText(card) {
  if (card.printed_text) return card.printed_text;
  return formatFaces(card, "oracle_text") || card.oracle_text || "";
}

function pickChinesePrint(cards) {
  const chinese = cards
    .filter((card) => card.lang === "zhs" || card.lang === "zht")
    .sort((a, b) => {
      if (a.lang !== b.lang) return a.lang === "zhs" ? -1 : 1;
      return String(b.released_at || "").localeCompare(String(a.released_at || ""));
    });
  return chinese[0] || null;
}

async function fetchJson(url) {
  await sleep(REQUEST_DELAY_MS);
  const env = { ...process.env };
  delete env.HTTP_PROXY;
  delete env.HTTPS_PROXY;
  delete env.ALL_PROXY;
  delete env.http_proxy;
  delete env.https_proxy;
  delete env.all_proxy;

  const runCurl = (usePinnedResolve = false) => {
    const args = [
      "-L",
      "--retry",
      "2",
      "--retry-delay",
      "1",
      "--max-time",
      "20",
      "-sS",
      "-H",
      "Accept: application/json",
      "-H",
      "User-Agent: mtg-agent-local-translation-fetcher/1.0",
      "-w",
      "\n__HTTP_STATUS__:%{http_code}",
      url
    ];
    if (usePinnedResolve) {
      args.splice(8, 0, "--resolve", "api.scryfall.com:443:104.26.9.230");
    }
    return execFileSync(
      "curl",
      args,
      { encoding: "utf8", env, maxBuffer: 8 * 1024 * 1024 }
    );
  };

  let output;
  try {
    output = runCurl(false);
  } catch (error) {
    const message = String(error.stderr || error.message || error).trim();
    if (!/Could not resolve host/i.test(message)) {
      throw new Error(message);
    }
    try {
      output = runCurl(true);
    } catch (retryError) {
      throw new Error(String(retryError.stderr || retryError.message || retryError).trim());
    }
  }

  const marker = "\n__HTTP_STATUS__:";
  const markerIndex = output.lastIndexOf(marker);
  const text = markerIndex >= 0 ? output.slice(0, markerIndex) : output;
  const status = markerIndex >= 0 ? Number(output.slice(markerIndex + marker.length).trim()) : 0;
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }

  if (status < 200 || status >= 300) {
    const message = data.details || data.message || `HTTP ${status}`;
    const error = new Error(message);
    error.status = status;
    error.data = data;
    throw error;
  }

  return data;
}

async function fetchNamedCard(name, groupType) {
  const exactName = NAME_ALIASES[name] || normalizeName(name);
  const params = new URLSearchParams({ exact: exactName });
  if (groupType === "token") {
    params.set("include_extras", "true");
  }

  try {
    return await fetchJson(`${SCRYFALL_API}/cards/named?${params.toString()}`);
  } catch (exactError) {
    const fuzzyParams = new URLSearchParams({ fuzzy: exactName });
    if (groupType === "token") fuzzyParams.set("include_extras", "true");
    return fetchJson(`${SCRYFALL_API}/cards/named?${fuzzyParams.toString()}`);
  }
}

async function fetchTokenPrint(name) {
  const query = `!"${normalizeName(name)}" type:token include:extras`;
  const url = `${SCRYFALL_API}/cards/search?${new URLSearchParams({ order: "released", q: query, unique: "prints" }).toString()}`;
  const data = await fetchJson(url);
  return Array.isArray(data.data) ? data.data[0] || null : null;
}

async function fetchPrints(card) {
  const query = `oracleid:${card.oracle_id} include:multilingual include:extras`;
  const params = new URLSearchParams({ order: "released", q: query, unique: "prints" });
  const data = await fetchJson(`${SCRYFALL_API}/cards/search?${params.toString()}`);
  return Array.isArray(data.data) ? data.data : [];
}

function buildTranslationPayload(englishCard, chineseCard, fetchedAt, missingReason = "") {
  return {
    source: "scryfall",
    fetchedAt,
    status: chineseCard ? "candidate" : "missing",
    missingReason,
    lang: chineseCard?.lang || "",
    scryfallUri: englishCard?.scryfall_uri || chineseCard?.scryfall_uri || "",
    sourceSet: chineseCard?.set || "",
    sourceCollectorNumber: chineseCard?.collector_number || "",
    english: {
      name: englishCard?.name || "",
      typeLine: getTypeLine(englishCard || {}),
      text: getRulesText(englishCard || "")
    },
    zh: {
      name: chineseCard ? getCardName(chineseCard) : "",
      typeLine: chineseCard ? getTypeLine(chineseCard) : "",
      text: chineseCard ? getRulesText(chineseCard) : ""
    }
  };
}

async function resolveTranslation(card, cache, fetchedAt) {
  const cacheKey = `${card.groupType}:${NAME_ALIASES[card.name] || normalizeName(card.name)}`;
  if (cache[cacheKey] && cache[cacheKey].missingReason !== "fetch failed") return cache[cacheKey];

  try {
    let englishCard = await fetchNamedCard(card.name, card.groupType);
    if (card.groupType === "token" && englishCard.type_line && !/token/i.test(englishCard.type_line)) {
      const tokenCard = await fetchTokenPrint(card.name);
      if (tokenCard) englishCard = tokenCard;
    }

    const prints = englishCard.oracle_id ? await fetchPrints(englishCard) : [englishCard];
    const chineseCard = pickChinesePrint(prints);
    const payload = buildTranslationPayload(
      englishCard,
      chineseCard,
      fetchedAt,
      chineseCard ? "" : "No zhs/zht print found on Scryfall"
    );
    cache[cacheKey] = payload;
    return payload;
  } catch (error) {
    const payload = buildTranslationPayload(null, null, fetchedAt, error.message);
    cache[cacheKey] = payload;
    return payload;
  }
}

async function main() {
  const manifest = loadJson(MANIFEST_PATH, null);
  if (!manifest || !Array.isArray(manifest.cards)) {
    throw new Error(`Invalid manifest: ${MANIFEST_PATH}`);
  }

  const cache = loadJson(CACHE_PATH, {});
  const fetchedAt = new Date().toISOString();
  let translated = 0;
  let missing = 0;

  for (let index = 0; index < manifest.cards.length; index += 1) {
    const card = manifest.cards[index];
    process.stdout.write(`[${index + 1}/${manifest.cards.length}] ${card.deck} - ${card.name} ... `);
    const translation = await resolveTranslation(card, cache, fetchedAt);
    card.translation = translation;
    if (translation.status === "candidate") {
      translated += 1;
      console.log(`${translation.zh.name || "candidate"} (${translation.lang})`);
    } else {
      missing += 1;
      console.log(`missing: ${translation.missingReason}`);
    }
  }

  manifest.generatedAt = fetchedAt;
  manifest.translationSource = {
    name: "Scryfall API",
    fetchedAt,
    preferredLang: "zhs",
    fallbackLang: "zht"
  };
  manifest.totals.translatedCardCount = translated;
  manifest.totals.missingTranslationCount = missing;

  saveJson(MANIFEST_PATH, manifest);
  saveJson(CACHE_PATH, cache);
  console.log(`Done. translated=${translated}, missing=${missing}`);
}

main().catch((error) => {
  console.error("Failed:", error);
  process.exitCode = 1;
});
