# SVE EBD 双语查卡工具

一个基于前端的 Shadowverse EVOLVE 查卡小工具，支持：

- 按 Expansion + 卡号后缀数字快速查卡
- 展示双语卡名（日文/中文）
- 展示卡图
- 展示双语卡面效果（日文/中文）
- 内置 SVE 中文术语表与规则速查
- 通过脚本自动抓取 EBD01~EBD04 卡图与文本并生成本地数据

---

## 项目结构

```text
.
├─ card_lookup.html                # 前端页面入口
├─ card_lookup.css                 # 前端样式
├─ card_lookup.js                  # 前端逻辑
├─ sve_search.js                   # 数据抓取与翻译脚本
├─ sve_zh_overrides.js             # 人工校订的中文卡名/卡面译文
├─ scripts/
│  └─ apply_zh_overrides.js        # 将人工校订译文同步到 JSON/CSV/Markdown
├─ docs/
│  ├─ sve-terminology.md           # SVE 中文术语表
│  └─ sve-rules.md                 # SVE 规则速查
└─ downloads/
   └─ ebd-full/
      ├─ EBD01/                    # 卡图
      ├─ EBD02/
      ├─ EBD03/
      ├─ EBD04/
      ├─ ebd_cards_zh.json         # 前端主数据源
      ├─ ebd_cards_zh.csv          # 导出表格
      ├─ download-summary.json     # 抓取统计
      └─ translation-cache.json    # 翻译缓存
```

---

## 快速开始

### 1. 生成/更新数据（可选）

如果你要重新抓取和翻译数据：

```bash
node sve_search.js
```

运行后会更新：

- `downloads/ebd-full/ebd_cards_zh.json`
- `downloads/ebd-full/ebd_cards_zh.csv`
- `downloads/ebd-full/download-summary.json`

如果只需要把已校订的中文译文重新同步到现有数据：

```bash
node scripts/apply_zh_overrides.js
```

该命令会更新：

- `downloads/ebd-full/ebd_cards_zh.json`
- `downloads/ebd-full/ebd_cards_zh.csv`
- `downloads/ebd-full/EBD01_卡效果_纯中文.md` ~ `EBD04_卡效果_纯中文.md`
- `downloads/ebd-full/translation-cache.json`

### 2. 启动前端

这是纯静态页面，建议用本地静态服务器打开（不要直接双击 html）。

```bash
npx serve -l 5173 .
```

浏览器访问：

- `http://localhost:5173/card_lookup.html`

---

## 使用说明

1. 第一步选择 Expansion（EBD01 ~ EBD04）
2. 第二步输入 cardno 中 `-` 后面的数字
   - 例如：`EBD01-001` 输入 `1` 或 `001` 都可以
3. 点击查询，显示：
   - 双语卡名
   - 卡图
   - 双语效果文本
   - 顶部按钮可查看术语表和规则速查

---

## 移动端使用

同一 Wi-Fi 下，手机可直接访问电脑静态服务：

1. 电脑启动服务：

```bash
npx serve -l 5173 .
```

2. 查电脑局域网 IP（Windows）：

```bash
ipconfig
```

3. 手机浏览器打开：

```text
http://你的局域网IP:5173/card_lookup.html
```

---

## 技术说明

- 前端：原生 HTML/CSS/JavaScript
- 数据来源：Shadowverse EVOLVE 官方卡表页面
- 翻译策略：
  - 机翻 + 缓存
  - 术语替换
  - 二次润色（标准卡牌语句风格）

---

## 注意事项

- 本项目用于学习与个人查询用途。
- 卡图与官方文本版权归原版权方所有。
- 若官方页面结构调整，`sve_search.js` 的解析规则可能需要同步更新。

---

## 后续可扩展

- 模糊搜索（按卡名关键词）
- 上一张/下一张快速切换
- PWA 离线支持
- Android/iOS 壳打包
