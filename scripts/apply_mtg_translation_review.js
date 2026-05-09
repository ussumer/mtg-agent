const fs = require("node:fs");
const path = require("node:path");
const { REVIEW_SOURCE_URLS, TRANSLATION_OVERRIDES } = require("./mtg_translation_overrides");

const ROOT = path.join(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "downloads", "mtg", "mtg_cards.json");

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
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

function buildSearchText(card) {
  const translation = card.translation || {};
  const images = (card.images || [])
    .map((image) => [image.fileName, image.variantLabel, image.setCode, image.collectorNumber].filter(Boolean).join(" "))
    .join(" ");

  return normalizeSearchText([
    card.name,
    card.deck,
    card.groupType,
    translation.english?.name,
    translation.english?.typeLine,
    translation.english?.text,
    translation.zh?.name,
    translation.zh?.typeLine,
    translation.zh?.text,
    (card.setCodes || []).join(" "),
    (card.collectorNumbers || []).join(" "),
    (card.variants || []).join(" "),
    images
  ].join(" "));
}

function hasEnglishPayload(translation) {
  return Boolean(
    translation?.english &&
    (translation.english.name || translation.english.typeLine || translation.english.text)
  );
}

function applyOverride(card, override, reviewedAt) {
  const current = card.translation || {};
  const english = hasEnglishPayload(current)
    ? current.english
    : { name: card.name, typeLine: "", text: "" };

  card.translation = {
    ...current,
    source: override.source,
    fetchedAt: current.fetchedAt || reviewedAt,
    status: "candidate",
    missingReason: "",
    lang: override.lang || "zhs",
    scryfallUri: current.scryfallUri || "",
    sourceSet: override.sourceSet || current.sourceSet || "",
    sourceCollectorNumber: override.sourceCollectorNumber || current.sourceCollectorNumber || "",
    english,
    zh: override.zh,
    review: {
      status: "confirmed",
      reviewedAt,
      method: "terminology-audit",
      note: override.note || "Manual terminology override."
    }
  };
}

function markReviewed(card, reviewedAt) {
  const current = card.translation || {};
  card.translation = {
    ...current,
    review: {
      ...(current.review || {}),
      status: "confirmed",
      reviewedAt,
      method: "terminology-audit",
      note: current.review?.note ||
        "Scryfall zhs/zht printed text checked against the MTG terminology audit; no override required."
    }
  };
}

function markUnresolved(card, reviewedAt) {
  const current = card.translation || {};
  card.translation = {
    ...current,
    review: {
      ...(current.review || {}),
      status: "needs_manual_translation",
      reviewedAt,
      method: "terminology-audit",
      note: current.missingReason || "No candidate translation remains after audit."
    }
  };
}

function main() {
  const manifest = loadJson(MANIFEST_PATH);
  if (!manifest || !Array.isArray(manifest.cards)) {
    throw new Error(`Invalid manifest: ${MANIFEST_PATH}`);
  }

  const reviewedAt = new Date().toISOString();
  let overrideCardCount = 0;
  let reviewedCardCount = 0;
  let unresolvedCardCount = 0;

  for (const card of manifest.cards) {
    const override = TRANSLATION_OVERRIDES[card.name];
    if (override) {
      applyOverride(card, override, reviewedAt);
      overrideCardCount += 1;
    } else if (card.translation?.status === "candidate") {
      markReviewed(card, reviewedAt);
    } else {
      markUnresolved(card, reviewedAt);
      unresolvedCardCount += 1;
    }

    if (card.translation?.review?.status === "confirmed") {
      reviewedCardCount += 1;
    }
    card.searchText = buildSearchText(card);
  }

  const translatedCardCount = manifest.cards.filter((card) => card.translation?.status === "candidate").length;
  const missingTranslationCount = manifest.cards.length - translatedCardCount;

  manifest.generatedAt = reviewedAt;
  manifest.totals = {
    ...(manifest.totals || {}),
    translatedCardCount,
    missingTranslationCount,
    reviewedCardCount,
    manualOverrideCount: overrideCardCount,
    unresolvedReviewCount: unresolvedCardCount
  };
  manifest.translationAudit = {
    reviewedAt,
    method: "terminology-audit",
    sourceUrls: REVIEW_SOURCE_URLS,
    reviewedCardCount,
    manualOverrideCount: overrideCardCount,
    unresolvedReviewCount: unresolvedCardCount
  };

  saveJson(MANIFEST_PATH, manifest);
  console.log(`Reviewed ${reviewedCardCount}/${manifest.cards.length} cards`);
  console.log(`Applied overrides: ${overrideCardCount}`);
  console.log(`Missing translations: ${missingTranslationCount}`);
  console.log(`Unresolved reviews: ${unresolvedCardCount}`);
}

main();
