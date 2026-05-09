const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const MTG_DIR = path.join(ROOT, "downloads", "mtg");
const OUTPUT_PATH = path.join(MTG_DIR, "mtg_cards.json");
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

function loadExistingManifest() {
  try {
    const parsed = JSON.parse(fs.readFileSync(OUTPUT_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function toPosixPath(value) {
  return value.split(path.sep).join("/");
}

function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function slugify(value) {
  const slug = normalizeSearchText(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || Buffer.from(String(value)).toString("hex").slice(0, 16);
}

function titleCaseIfLower(value) {
  if (/[A-Z]/.test(value)) return value;
  return value.replace(/\b([a-z])([a-z']*)/g, (_match, first, rest) => `${first.toUpperCase()}${rest}`);
}

function stripCopyMarkers(baseName) {
  let value = baseName.trim();
  let changed = true;
  while (changed) {
    const next = value.replace(/\s+-\s+副本(?:\s+\(\d+\))?$/u, "").trim();
    changed = next !== value;
    value = next;
  }
  return value.replace(/(\([A-Za-z0-9_-]{12,}\))\s+\(\d+\)$/u, "$1").trim();
}

function stripSourceId(baseName) {
  const match = baseName.match(/\s+\(([A-Za-z0-9_-]{12,})\)$/u);
  if (!match) return { label: baseName.trim(), sourceId: "" };
  return {
    label: baseName.slice(0, match.index).trim(),
    sourceId: match[1]
  };
}

function parseImageName(fileName) {
  const ext = path.extname(fileName);
  const withoutExt = fileName.slice(0, -ext.length);
  const { label, sourceId } = stripSourceId(stripCopyMarkers(withoutExt));
  const bracketSet = label.match(/\[([A-Z0-9]{2,6})\]/u);
  const collector = label.match(/\{([^}]+)\}/u);
  const parenSet = !bracketSet ? label.match(/\(([A-Z0-9]{2,6})\s+([A-Za-z0-9]+)\)/u) : null;
  const setCode = bracketSet?.[1] || parenSet?.[1] || "";
  const collectorNumber = collector?.[1] || parenSet?.[2] || "";
  const labelWithoutSet = label.replace(/\[[^\]]+\]/gu, "").replace(/\{[^}]+\}/gu, "").replace(/\s+/g, " ").trim();
  const nameMatch = labelWithoutSet.match(/^(.+?)(?:\s+\(.+\))?$/u);
  const rawName = (nameMatch?.[1] || labelWithoutSet).trim();
  const cardName = titleCaseIfLower(rawName);
  const variantLabel = label.replace(rawName, "").trim().replace(/^\s+/, "") || "";

  return {
    cardName,
    normalizedName: normalizeSearchText(cardName),
    variantLabel,
    setCode,
    collectorNumber,
    sourceId,
    extension: ext.toLowerCase()
  };
}

function listImageFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function buildManifest() {
  const existingManifest = loadExistingManifest();
  const existingCards = new Map(Array.isArray(existingManifest.cards) ? existingManifest.cards.map((card) => [card.id, card]) : []);
  const groups = fs.readdirSync(MTG_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => {
      if (a === "Token") return 1;
      if (b === "Token") return -1;
      return a.localeCompare(b, "en", { sensitivity: "base" });
    });

  const manifestGroups = [];
  const cards = [];

  for (const groupName of groups) {
    const groupDir = path.join(MTG_DIR, groupName);
    const files = listImageFiles(groupDir);
    const grouped = new Map();
    const groupType = groupName.toLowerCase() === "token" ? "token" : "deck";

    for (const fileName of files) {
      const parsed = parseImageName(fileName);
      const key = parsed.normalizedName || normalizeSearchText(fileName);
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: `${slugify(groupName)}__${slugify(parsed.cardName || fileName)}`,
          deck: groupName,
          groupType,
          name: parsed.cardName || fileName,
          normalizedName: key,
          images: []
        });
      }

      const card = grouped.get(key);
      card.images.push({
        path: toPosixPath(path.relative(ROOT, path.join(groupDir, fileName))),
        fileName,
        variantLabel: parsed.variantLabel,
        setCode: parsed.setCode,
        collectorNumber: parsed.collectorNumber,
        sourceId: parsed.sourceId,
        extension: parsed.extension
      });
    }

    const groupCards = [...grouped.values()]
      .map((card) => {
        const existing = existingCards.get(card.id);
        card.images.sort((a, b) => a.fileName.localeCompare(b.fileName, "en", { sensitivity: "base" }));
        card.quantity = card.images.length;
        card.setCodes = unique(card.images.map((image) => image.setCode));
        card.collectorNumbers = unique(card.images.map((image) => image.collectorNumber));
        card.variants = unique(card.images.map((image) => image.variantLabel));
        if (existing?.translation) {
          card.translation = existing.translation;
        }
        card.searchText = normalizeSearchText([
          card.name,
          card.deck,
          card.groupType,
          card.translation?.zh?.name,
          card.translation?.zh?.typeLine,
          card.translation?.zh?.text,
          card.setCodes.join(" "),
          card.collectorNumbers.join(" "),
          card.variants.join(" "),
          card.images.map((image) => image.fileName).join(" ")
        ].join(" "));
        return card;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

    cards.push(...groupCards);
    manifestGroups.push({
      name: groupName,
      type: groupType,
      cardCount: groupCards.length,
      imageCount: files.length
    });
  }

  const totals = {
    groupCount: manifestGroups.length,
    mainDeckCount: manifestGroups.filter((group) => group.type === "deck").length,
    tokenGroupCount: manifestGroups.filter((group) => group.type === "token").length,
    cardCount: cards.length,
    imageCount: cards.reduce((sum, card) => sum + card.quantity, 0),
    translatedCardCount: cards.filter((card) => card.translation?.status === "candidate").length,
    missingTranslationCount: cards.filter((card) => card.translation?.status !== "candidate").length,
    reviewedCardCount: cards.filter((card) => card.translation?.review?.status === "confirmed").length,
    manualOverrideCount: cards.filter((card) => {
      if (card.translation?.review?.status !== "confirmed") return false;
      return card.translation?.source && card.translation.source !== "scryfall";
    }).length,
    unresolvedReviewCount: cards.filter((card) => card.translation?.review?.status === "needs_manual_translation").length
  };

  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    sourceDir: "downloads/mtg",
    groups: manifestGroups,
    totals,
    cards
  };
  if (existingManifest.translationSource) {
    manifest.translationSource = existingManifest.translationSource;
  }
  if (existingManifest.translationAudit) {
    manifest.translationAudit = existingManifest.translationAudit;
  }
  return manifest;
}

function main() {
  if (!fs.existsSync(MTG_DIR)) {
    throw new Error(`MTG directory not found: ${MTG_DIR}`);
  }

  const manifest = buildManifest();
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(`Wrote ${OUTPUT_PATH}`);
  console.log(`Decks: ${manifest.totals.mainDeckCount}, token groups: ${manifest.totals.tokenGroupCount}`);
  console.log(`Cards: ${manifest.totals.cardCount}, images: ${manifest.totals.imageCount}`);
}

main();
