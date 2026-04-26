/**
 * SVE EBD 全套抓图与汉化索引生成
 * 逻辑：固定抓取 EBD01~EBD04 全卡图，并生成日中对照清单
 */

const fs = require("node:fs/promises");
const path = require("node:path");
const { CURATED_NAME_OVERRIDES, CURATED_EFFECT_OVERRIDES } = require("./sve_zh_overrides");

const SITE_ORIGIN = "https://shadowverse-evolve.com";
const OUTPUT_DIR = path.join(__dirname, "downloads", "ebd-full");
const TRANSLATE_CACHE_PATH = path.join(OUTPUT_DIR, "translation-cache.json");

const EXPANSIONS = [
  { code: "EBD01", jp: "EXビギナーデッキ「エルフ」" },
  { code: "EBD02", jp: "EXビギナーデッキ「ウィッチ」" },
  { code: "EBD03", jp: "EXビギナーデッキ「ナイトメア」" },
  { code: "EBD04", jp: "EXビギナーデッキ「ビショップ」" }
];

const GLOSSARY_REPLACEMENTS = [
  [/フェアリー/g, "妖精"],
  [/エルフ/g, "精灵"],
  [/ウィッチ/g, "巫师"],
  [/ナイトメア/g, "梦魇"],
  [/ビショップ/g, "主教"],
  [/ドラゴン/g, "龙族"],
  [/ロイヤル/g, "皇家"],
  [/ニュートラル/g, "中立"],
  [/リーダー/g, "主战者"],
  [/フォロワー/g, "随从"],
  [/スペル/g, "法术"],
  [/アミュレット/g, "护符"],
  [/トークン/g, "衍生物"],
  [/サークル/g, "圆环"],
  [/ダンサー/g, "舞者"],
  [/クイーン/g, "女王"],
  [/プリンセス/g, "公主"],
  [/ナチュラル/g, "自然"],
  [/ワンダー/g, "奇迹"],
  [/ツリー/g, "树"],
  [/ファンファーレ/g, "入场曲"],
  [/進化/g, "进化"],
  [/攻撃力/g, "攻击力"],
  [/体力/g, "体力"],
  [/コスト/g, "费用"],
  [/カード/g, "卡牌"],
  [/フォロワー/g, "随从"],
  [/EXエリア/g, "EX区域"],
  [/の/g, "之"],
  [/・/g, "·"]
];

const NAME_OVERRIDES = {
  "自然の妖精姫・アリア": "自然妖精公主·阿丽雅",
  "瘴気の妖精姫・アリア": "瘴气妖精公主·阿丽雅",
  "揺蕩う意志・スピネ": "漂浮的意志·丝碧涅",
  "クイーンセイバー・シンシア": "女王剑士·辛西亚",
  "フェアリーブレイダー・アマツ": "妖精剑师·阿玛兹",
  "薫交の天宮・バックウッド": "薰交天宫·巴克伍德",
  "重なり合う決意": "交织的决心",
  "自然の導き": "大自然的导引",
  "ティターニアの妖精郷": "提泰妮娅的妖精乡",
  ...CURATED_NAME_OVERRIDES
};

function sanitizeFileName(value) {
  return String(value || "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

function parseCardsFromHtml(html) {
  const cards = [];
  const cardRegex = /<li(?:\s+class="[^"]*")?><a\s+href="[^"]*cardno=([^&"']+)[^\"]*"[^>]*><img\s+src="([^"]+)"[^>]*?(?:alt|title)="([^"]*)"[\s\S]*?<\/a><\/li>/gi;
  let match;

  while ((match = cardRegex.exec(html)) !== null) {
    const cardno = decodeURIComponent(match[1]).trim();
    const imageUrl = new URL(match[2], SITE_ORIGIN).toString();
    const jpName = match[3].replace(/\s+/g, " ").trim();
    cards.push({ cardno, jpName, imageUrl });
  }

  return cards;
}

function parseMaxPage(html) {
  const pageMatch = html.match(/var\s+max_page\s*=\s*(\d+)\s*;/i);
  return pageMatch ? Number(pageMatch[1]) : 1;
}

function decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function parseEffectTextFromDetailHtml(html) {
  const detailMatch = html.match(/<div class="detail">([\s\S]*?)<\/div>/i);
  if (!detailMatch) {
    return "";
  }

  const raw = detailMatch[1]
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, (_m, alt) => `【${alt}】`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  const normalized = decodeHtmlEntities(raw)
    .replace(/\r/g, "")
    .split("\n")
    .map(line => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

  return normalized;
}

function applyGlossaryFallback(jpName) {
  let result = String(jpName || "");
  for (const [regex, replacement] of GLOSSARY_REPLACEMENTS) {
    result = result.replace(regex, replacement);
  }
  return result;
}

function countMatches(value, regex) {
  const m = String(value || "").match(regex);
  return m ? m.length : 0;
}

function shouldPreferGlossary(machineTranslated, glossaryText) {
  const cjkCount = countMatches(machineTranslated, /[\u4e00-\u9fff]/g);
  const latinCount = countMatches(machineTranslated, /[A-Za-z]/g);
  if (latinCount > cjkCount && glossaryText !== machineTranslated) {
    return true;
  }

  if (/^[\x00-\x7F\s·._-]+$/.test(machineTranslated) && glossaryText !== machineTranslated) {
    return true;
  }

  return false;
}

function normalizeEffectTerms(text) {
  return String(text || "")
    .replace(/\[(?:Fanfare|ファンファーレ)\]|【(?:Fanfare|ファンファーレ)】/gi, "【入场曲】")
    .replace(/\[(?:Last\s*Words?|Lastword)\]|【(?:Last\s*Words?|Lastword)】/gi, "【遗言】")
    .replace(/\[(?:Dash|疾走)\]|【(?:Dash|疾走)】/gi, "【疾驰】")
    .replace(/\[(?:Rush|突進)\]|【(?:Rush|突進)】/gi, "【突进】")
    .replace(/\[(?:Ward|守護|保护|守护)\]|【(?:Ward|守護|保护|守护)】/gi, "【守护】")
    .replace(/\[(?:Act|アクト|激活|起动|起動)\]|【(?:Act|アクト|激活|起动|起動)】/gi, "【起动】")
    .replace(/\[(?:ATK|攻击)\]/gi, "【攻击力】")
    .replace(/\[(?:HP|生命)\]/gi, "【体力】")
    .replace(/\[花费(\d+)\]/g, "【费用$1】")
    .replace(/\[(?:精灵|巫师|梦魇|主教|龙族|皇家|中立)\]/g, (m) => `【${m.slice(1, -1)}】`)
    .replace(/追随者|部下/g, "随从")
    .replace(/令牌|代币/g, "衍生物")
    .replace(/首领/g, "主战者")
    .replace(/场地/g, "战场")
    .replace(/花费/g, "费用")
    .replace(/生命值|生命/g, "体力")
    .replace(/攻击\s*\+/g, "攻击力+")
    .replace(/体力\s*\+/g, "体力+")
    .replace(/EX区域/g, "EX区域")
    .replace(/\[|\]/g, "")
    .replace(/《进化》/g, "【进化】")
    .replace(/\s+：/g, "：")
    .replace(/\s+/g, " ")
    .trim();
}

function polishEffectLine(jaLine, zhLine) {
  let line = normalizeEffectTerms(zhLine);

  if (/^――+/.test(jaLine)) {
    return "―――――――――――――――";
  }

  if (/ファンファーレ/.test(jaLine) && !line.startsWith("【入场曲】")) {
    line = `【入场曲】${line.replace(/^【[^】]+】/, "").trim()}`;
  }
  if (/超進化時/.test(jaLine)) {
    line = `【超进化时】${line.replace(/^【[^】]+】/, "").trim()}`;
  } else if (/進化時/.test(jaLine) && !/^【进化/.test(line)) {
    line = `【进化时】${line.replace(/^【[^】]+】/, "").trim()}`;
  }
  if (/ラストワード/.test(jaLine) && !line.startsWith("【遗言】")) {
    line = `【遗言】${line.replace(/^【[^】]+】/, "").trim()}`;
  }
  if (/守護/.test(jaLine) && !line.startsWith("【守护】")) {
    line = `【守护】${line.replace(/^【[^】]+】/, "").trim()}`;
  }
  if (/起動/.test(jaLine) && !line.startsWith("【起动】")) {
    line = `【起动】${line.replace(/^【[^】]+】/, "").trim()}`;
  }

  if (/これを【アクト】/.test(jaLine)) {
    line = line.replace(/^(【起动】)?\s*选择这个幕[:：]?/i, "【起动】将此卡横置：");
    if (!line.startsWith("【起动】")) {
      line = `【起动】${line}`;
    }
  }

  line = line
    .replace(/(\d+)枚をEX区域に置く/g, "将$1张置入EX区域")
    .replace(/(\d+)枚をEXエリアに置く/g, "将$1张置入EX区域")
    .replace(/(\d+)体を場に出す/g, "将$1个置入战场")
    .replace(/を場に出す/g, "置入战场")
    .replace(/をEX区域に置く/g, "置入EX区域")
    .replace(/をEXエリアに置く/g, "置入EX区域")
    .replace(/それを破壊する/g, "将其破坏")
    .replace(/破壊する/g, "破坏")
    .replace(/を選ぶ/g, "选择")
    .replace(/自分の/g, "己方")
    .replace(/相手の/g, "对手的")
    .replace(/このターン/g, "本回合")
    .replace(/プレイする際/g, "使用时")
    .replace(/コストを-([0-9]+)/g, "费用-$1")
    .replace(/場にいる限り/g, "只要其在战场上")
    .replace(/場かEX区域にある限り/g, "只要其在战场或EX区域")
    .replace(/最后一句/g, "")
    .replace(/有一个破折号/g, "获得【疾驰】")
    .replace(/进化从/g, "从")
    .replace(/\(带有【疾驰】的随从可以从他们继续的回合开始攻击\)/g, "（具有【疾驰】的随从在登场回合即可攻击）")
    .replace(/\(带有冲锋的随从可以在场上转身后攻击对手的随从。\)/g, "（具有【突进】的随从在登场回合可以攻击对方随从）")
    .replace(/\s+。/g, "。")
    .replace(/：\s+/g, "：")
    .replace(/\s+/g, " ")
    .trim();

  return line;
}

function polishEffectZh(effectJa, effectZhRaw) {
  if (!effectJa) {
    return "";
  }

  const jaLines = effectJa.split("\n").map((x) => x.trim());
  const zhLines = String(effectZhRaw || "").split("\n").map((x) => x.trim());

  const polished = jaLines.map((jaLine, idx) => {
    const rawLine = zhLines[idx] || zhLines[zhLines.length - 1] || "";
    return polishEffectLine(jaLine, rawLine || jaLine);
  });

  return polished.filter(Boolean).join("\n");
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; SVE-EBD-Crawler/1.0)",
      "accept-language": "ja,en;q=0.8,zh-CN;q=0.6"
    }
  });

  if (!res.ok) {
    throw new Error(`请求失败 ${res.status}: ${url}`);
  }
  return res.text();
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; SVE-EBD-Crawler/1.0)"
    }
  });

  if (!res.ok) {
    throw new Error(`下载失败 ${res.status}: ${url}`);
  }

  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function fetchExpansionCards(expansionCode) {
  const firstUrl = `${SITE_ORIGIN}/cardlist/cardsearch/?expansion=${encodeURIComponent(expansionCode)}&view=image`;
  const firstHtml = await fetchText(firstUrl);
  const maxPage = parseMaxPage(firstHtml);

  const map = new Map();
  for (const card of parseCardsFromHtml(firstHtml)) {
    map.set(card.cardno, card);
  }

  for (let page = 2; page <= maxPage; page += 1) {
    const exUrl = `${SITE_ORIGIN}/cardlist/cardsearch_ex?expansion=${encodeURIComponent(expansionCode)}&view=image&page=${page}`;
    const exHtml = await fetchText(exUrl);
    for (const card of parseCardsFromHtml(exHtml)) {
      map.set(card.cardno, card);
    }
  }

  const cards = [...map.values()].sort((a, b) => a.cardno.localeCompare(b.cardno));
  return { cards, maxPage };
}

async function fetchCardDetailEffect(expansionCode, cardNo) {
  const detailUrl = `${SITE_ORIGIN}/cardlist/?cardno=${encodeURIComponent(cardNo)}&expansion=${encodeURIComponent(expansionCode)}&view=text`;
  const html = await fetchText(detailUrl);
  const effectJa = parseEffectTextFromDetailHtml(html);
  return { effectJa, detailUrl };
}

async function loadTranslationCache() {
  try {
    const raw = await fs.readFile(TRANSLATE_CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed;
    }
    return {};
  } catch {
    return {};
  }
}

async function saveTranslationCache(cache) {
  await fs.writeFile(TRANSLATE_CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
}

async function translateJaToZh(jpName, cache) {
  if (NAME_OVERRIDES[jpName]) {
    cache[jpName] = NAME_OVERRIDES[jpName];
    return { zh: NAME_OVERRIDES[jpName], source: "override" };
  }

  if (cache[jpName]) {
    const glossary = applyGlossaryFallback(jpName);
    if (shouldPreferGlossary(cache[jpName], glossary)) {
      cache[jpName] = glossary;
      return { zh: glossary, source: "glossary" };
    }
    return { zh: cache[jpName], source: "cache" };
  }

  const endpoint = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(jpName)}&langpair=ja|zh-CN`;
  try {
    const res = await fetch(endpoint, {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; SVE-EBD-Crawler/1.0)"
      }
    });
    if (res.ok) {
      const data = await res.json();
      const translated = String(data?.responseData?.translatedText || "").trim();
      if (translated) {
        const glossary = applyGlossaryFallback(jpName);
        const finalText = shouldPreferGlossary(translated, glossary) ? glossary : translated;
        const source = finalText === translated ? "mymemory" : "glossary";
        cache[jpName] = finalText;
        return { zh: finalText, source };
      }
    }
  } catch {
    // ignore and fallback
  }

  const fallback = applyGlossaryFallback(jpName);
  cache[jpName] = fallback;
  return { zh: fallback, source: "glossary" };
}

async function translateEffectJaToZh(effectJa, cache) {
  if (!effectJa) {
    return { zh: "", source: "none" };
  }

  const lines = effectJa.split("\n").map(line => line.trim()).filter(Boolean);
  const translatedLines = [];
  const sourceTags = new Set();

  for (const line of lines) {
    const { zh, source } = await translateJaToZh(line, cache);
    translatedLines.push(zh);
    sourceTags.add(source);
  }

  return {
    zh: translatedLines.join("\n"),
    source: sourceTags.size === 1 ? [...sourceTags][0] : "mixed"
  };
}

function toCsv(rows) {
  const header = [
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
  const escaped = (value) => {
    const text = String(value ?? "").replace(/"/g, '""');
    return `"${text}"`;
  };

  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push([
      row.expansion,
      row.cardno,
      row.jpName,
      row.zhName,
      row.nameTranslationSource,
      row.effectJa,
      row.effectZhRaw,
      row.effectZh,
      row.effectTranslationSource,
      row.detailUrl,
      row.imagePath,
      row.imageUrl
    ].map(escaped).join(","));
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  console.log("=========================================");
  console.log("   SVE EBD01~EBD04 全套抓图 + 汉化索引   ");
  console.log("=========================================\n");

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const translationCache = await loadTranslationCache();

  const allRows = [];
  const summary = [];

  for (const expansion of EXPANSIONS) {
    process.stdout.write(`抓取 ${expansion.code} ... `);
    const { cards, maxPage } = await fetchExpansionCards(expansion.code);
    console.log(`共 ${cards.length} 张 (分页 ${maxPage})`);

    const expansionDir = path.join(OUTPUT_DIR, expansion.code);
    await fs.mkdir(expansionDir, { recursive: true });

    let downloadCount = 0;
    let effectCount = 0;
    for (const card of cards) {
      const ext = path.extname(new URL(card.imageUrl).pathname) || ".png";
      const fileName = `${card.cardno}${ext}`;
      const outPath = path.join(expansionDir, sanitizeFileName(fileName));
      const relativePath = path.relative(__dirname, outPath).replace(/\\/g, "/");

      try {
        await fs.access(outPath);
      } catch {
        const bin = await fetchBuffer(card.imageUrl);
        await fs.writeFile(outPath, bin);
        downloadCount += 1;
      }

      const { zh, source } = await translateJaToZh(card.jpName, translationCache);
      const { effectJa, detailUrl } = await fetchCardDetailEffect(expansion.code, card.cardno);
      const effectTranslated = await translateEffectJaToZh(effectJa, translationCache);
      const curatedEffectZh = CURATED_EFFECT_OVERRIDES[card.cardno];
      const effectZhPolished = curatedEffectZh || polishEffectZh(effectJa, effectTranslated.zh);
      if (effectJa) {
        effectCount += 1;
      }

      allRows.push({
        expansion: expansion.code,
        cardno: card.cardno,
        jpName: card.jpName,
        zhName: zh,
        nameTranslationSource: source,
        effectJa,
        effectZhRaw: curatedEffectZh || effectTranslated.zh,
        effectZh: effectZhPolished,
        effectTranslationSource: curatedEffectZh ? "curated" : effectTranslated.source,
        detailUrl,
        imagePath: relativePath,
        imageUrl: card.imageUrl
      });
    }

    summary.push({
      expansion: expansion.code,
      jpTitle: expansion.jp,
      totalCards: cards.length,
      newDownloaded: downloadCount,
      effectsExtracted: effectCount
    });
  }

  await saveTranslationCache(translationCache);

  const manifestJsonPath = path.join(OUTPUT_DIR, "ebd_cards_zh.json");
  const manifestCsvPath = path.join(OUTPUT_DIR, "ebd_cards_zh.csv");
  const summaryPath = path.join(OUTPUT_DIR, "download-summary.json");

  await fs.writeFile(manifestJsonPath, `${JSON.stringify(allRows, null, 2)}\n`, "utf8");
  await fs.writeFile(manifestCsvPath, toCsv(allRows), "utf8");
  await fs.writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");

  const total = summary.reduce((acc, item) => acc + item.totalCards, 0);
  const downloaded = summary.reduce((acc, item) => acc + item.newDownloaded, 0);
  const effectsTotal = summary.reduce((acc, item) => acc + item.effectsExtracted, 0);

  console.log("\n-----------------------------------------");
  console.log(`四套总卡数: ${total}`);
  console.log(`本次新增下载: ${downloaded}`);
  console.log(`提取效果数: ${effectsTotal}`);
  console.log(`图片目录: ${OUTPUT_DIR}`);
  console.log(`汉化 JSON: ${manifestJsonPath}`);
  console.log(`汉化 CSV : ${manifestCsvPath}`);
  console.log(`汇总文件: ${summaryPath}`);
  console.log("-----------------------------------------");
}

main().catch((error) => {
  console.error("执行失败:", error);
  process.exitCode = 1;
});
