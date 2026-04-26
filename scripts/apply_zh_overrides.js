const fs = require("node:fs");
const path = require("node:path");
const { CURATED_NAME_OVERRIDES, CURATED_EFFECT_OVERRIDES } = require("../sve_zh_overrides");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "downloads", "ebd-full");
const JSON_PATH = path.join(DATA_DIR, "ebd_cards_zh.json");
const CSV_PATH = path.join(DATA_DIR, "ebd_cards_zh.csv");
const CACHE_PATH = path.join(DATA_DIR, "translation-cache.json");

const CSV_HEADER = [
  "expansion",
  "cardno",
  "jpName",
  "zhName",
  "nameTranslationSource",
  "effectJa",
  "effectZhRaw",
  "effectZh",
  "effectTranslationSource",
  "detailUrl",
  "imagePath",
  "imageUrl"
];

function escapeCsv(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function toCsv(rows) {
  const lines = [CSV_HEADER.join(",")];
  for (const row of rows) {
    lines.push(CSV_HEADER.map((key) => escapeCsv(row[key])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function writeMarkdownByExpansion(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.expansion)) groups.set(row.expansion, []);
    groups.get(row.expansion).push(row);
  }

  for (const [expansion, cards] of groups) {
    const parts = [`# ${expansion} 卡效果（纯中文）`, ""];
    for (const card of cards) {
      parts.push(`## ${card.cardno} ${card.zhName}`);
      parts.push(card.effectZh || "无效果文本");
      parts.push("");
    }
    fs.writeFileSync(path.join(DATA_DIR, `${expansion}_卡效果_纯中文.md`), `${parts.join("\n")}\n`, "utf8");
  }
}

function syncTranslationCache(rows) {
  let cache = {};
  try {
    cache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
  } catch {
    cache = {};
  }

  for (const row of rows) {
    if (row.jpName && row.zhName) {
      cache[row.jpName] = row.zhName;
    }

    const jaLines = String(row.effectJa || "").split("\n").map((line) => line.trim()).filter(Boolean);
    const zhLines = String(row.effectZh || "").split("\n").map((line) => line.trim()).filter(Boolean);
    if (jaLines.length === zhLines.length) {
      jaLines.forEach((line, index) => {
        cache[line] = zhLines[index];
      });
    }
  }

  fs.writeFileSync(CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
}

function main() {
  const rows = JSON.parse(fs.readFileSync(JSON_PATH, "utf8"));

  for (const row of rows) {
    const zhName = CURATED_NAME_OVERRIDES[row.jpName];
    if (zhName) {
      row.zhName = zhName;
      row.nameTranslationSource = "curated";
    }

    const effectZh = CURATED_EFFECT_OVERRIDES[row.cardno];
    if (typeof effectZh === "string") {
      row.effectZh = effectZh;
      row.effectZhRaw = effectZh;
      row.effectTranslationSource = "curated";
    } else if (!row.effectJa) {
      row.effectZh = "";
      row.effectZhRaw = "";
      row.effectTranslationSource = "none";
    }
  }

  rows.sort((a, b) => a.cardno.localeCompare(b.cardno));

  fs.writeFileSync(JSON_PATH, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
  fs.writeFileSync(CSV_PATH, toCsv(rows), "utf8");
  writeMarkdownByExpansion(rows);
  syncTranslationCache(rows);

  const curatedEffects = rows.filter((row) => row.effectTranslationSource === "curated").length;
  const curatedNames = rows.filter((row) => row.nameTranslationSource === "curated").length;
  console.log(`Applied curated names: ${curatedNames}`);
  console.log(`Applied curated effects: ${curatedEffects}`);
}

main();
