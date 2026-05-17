# MTG 卡图查阅工具

一个纯前端的本地 MTG 卡图与译文索引工具，当前适配 `downloads/mtg` 下的四套牌组：

- Amulet Titan
- Boros Energy
- Jeskai Blink
- UR Affinity

`Token` 目录会作为衍生物卡图单独进入索引，但不计入四套主牌组。

## 功能

- 按牌组、英文卡名、系列代码、编号或文件名搜索本地卡图
- 同名卡自动合并重复份数，查阅时显示一张代表卡图
- 记录本机查询历史，支持上一张、下一张、回到栈顶
- 从 Scryfall API 同步英文 oracle 与简中/繁中印刷译文
- 展示英文原文、中文译文、译文来源和术语审核状态
- 接入 OpenAI-compatible Chat Completions，可直接询问规则，也可引用多张卡一起询问牌效，并可选择模型内置联网或外接 Tavily-compatible 搜索
- 提供术语表和基础规则查阅入口
- 使用 `downloads/mtg/mtg_cards.json` 作为前端数据源

## 项目结构

```text
.
├─ card_lookup.html                 # 前端页面入口
├─ card_lookup.css                  # 前端样式
├─ card_lookup.js                   # 前端逻辑
├─ scripts/
│  ├─ build_mtg_manifest.js         # 从 downloads/mtg 生成本地图片索引
│  ├─ fetch_mtg_translations.js     # 从 Scryfall 同步候选译文
│  ├─ mtg_translation_overrides.js  # 无官方候选或格式异常牌的覆写表
│  └─ apply_mtg_translation_review.js # 应用术语审核与补译标记
├─ docs/
│  ├─ mtg-terminology.md            # MTG 术语速查
│  └─ mtg-rules.md                  # 游戏基本规则查阅位置
└─ downloads/
   └─ mtg/
      ├─ Amulet Titan/              # 主牌组卡图
      ├─ Boros Energy/
      ├─ Jeskai Blink/
      ├─ UR Affinity/
      ├─ Token/                     # 衍生物卡图
      └─ mtg_cards.json             # 前端主数据源
```

## 更新图片索引

当 `downloads/mtg` 里的图片有增删或文件名变化时，重新生成 manifest：

```bash
node scripts/build_mtg_manifest.js
```

同步或刷新 Scryfall 候选译文：

```bash
node scripts/fetch_mtg_translations.js
```

应用术语审核、补齐无中文印刷记录的牌，并把审核结果写回 manifest：

```bash
node scripts/apply_mtg_translation_review.js
```

## 启动前端

这是纯静态页面，需要通过本地静态服务器访问，避免浏览器拦截 `fetch` 读取 JSON。

```bash
python3 -m http.server 5173
```

浏览器访问：

```text
http://localhost:5173/card_lookup.html
```

## 使用

1. 选择全部主牌组、单个牌组或 Token/衍生物。
2. 输入英文卡名、系列代码、编号或文件名关键词。
3. 在匹配列表中选择卡牌，查看代表卡图。
4. 在牌面文本区查看英文原文、中文译文和译文来源。
5. 在“AI 问卡效”区可直接提问；需要让模型看到本地牌面时，点击“引用当前卡”，切换到其他卡后可继续引用多张卡。再填写 OpenAI-compatible Base URL、模型和 API Key；需要外接搜索时选择“外接搜索 / Tavily”并填写搜索接口。
6. 在页面顶部“术语与规则”区打开页面内弹窗，查阅术语或游戏基本规则位置。

查询历史保存在当前浏览器的 `localStorage` 中，不会写入仓库文件。

## AI 接口

- 默认 Base URL：`https://api.openai.com/v1`
- 调用接口：`POST /chat/completions`
- 有引用卡牌时，请求会带上引用池中所有卡牌的英文/中文牌面文本、牌组、系列和编号；没有引用卡牌时也可以直接询问通用规则。
- 如果勾选保存 LLM 或搜索 API Key，密钥会写入当前浏览器的 `localStorage`。
- 联网方式可选：关闭、模型内置联网、外接搜索 / Tavily。
- 模型内置联网只是提示模型联网；实际能否联网取决于你使用的网关和模型。
- 外接搜索默认使用 Tavily Search API：`https://api.tavily.com/search`，请求结果会附加到 LLM 上下文。
- 译文核验会先直接调用 Scryfall API，通过英文卡名精确匹配并读取同一 oracle_id 的简中/繁中印刷文本；Tavily 只作为补充网页搜索。
- 外接搜索会按问题自动选择检索策略：译文核验优先限制在 Scryfall、Gatherer、Wizards；规则问题会扩展到 MTG 资料站和社区讨论。
- 如果浏览器报 CORS 错误，需要换用允许网页调用的 OpenAI-compatible 或 Tavily-compatible 代理 Base URL。

## 查阅位置

- 页面内弹窗：顶部“术语查阅”和“游戏基本规则查阅”按钮
- 本地术语速查源文件：`docs/mtg-terminology.md`
- 本地规则索引源文件：`docs/mtg-rules.md`

## 注意事项

- 本项目用于个人卡图、译文与规则查阅。
- 卡图与官方文本版权归原版权方所有。
- Scryfall 没有简中/繁中印刷记录的卡，由 `scripts/mtg_translation_overrides.js` 按 `docs/mtg-terminology.md` 补译并标记为已审核。
- 如果新增牌组目录，运行 manifest 脚本后会自动进入前端选项。
