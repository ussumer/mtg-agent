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
3. 在匹配列表中选择卡牌，查看卡图并切换同名多图。
4. 在牌面文本区查看英文原文、中文译文和译文来源。
5. 在页面顶部“术语与规则”区打开页面内弹窗，查阅术语或游戏基本规则位置。

查询历史保存在当前浏览器的 `localStorage` 中，不会写入仓库文件。

## 查阅位置

- 页面内弹窗：顶部“术语查阅”和“游戏基本规则查阅”按钮
- 本地术语速查源文件：`docs/mtg-terminology.md`
- 本地规则索引源文件：`docs/mtg-rules.md`

## 注意事项

- 本项目用于个人卡图、译文与规则查阅。
- 卡图与官方文本版权归原版权方所有。
- Scryfall 没有简中/繁中印刷记录的卡，由 `scripts/mtg_translation_overrides.js` 按 `docs/mtg-terminology.md` 补译并标记为已审核。
- 如果新增牌组目录，运行 manifest 脚本后会自动进入前端选项。
