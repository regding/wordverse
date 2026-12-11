# Wordverse · 单词宇宙

> 十个玩法各异的背单词游戏。流星、翻牌、拼写、贪吃蛇、宾果、决斗、字母工坊、赛车、找词与侦探——总有一种让你记住它。

[![Wordverse 大厅](docs/preview.png)](https://regding.github.io/wordverse/)

## 在线游玩

**GitHub Pages**：<https://regding.github.io/wordverse/>

## 十款游戏

| # | 游戏 | 玩法 | 一句话 |
| --- | --- | --- | --- |
| 01 | [单词流星雨 · Wordfall](games/wordfall/) | 动作 / 反应 | 击碎坠落的单词流星，连击、金流星与 Boss 战。 |
| 02 | [词义连连看 · Word Match](games/match/) | 记忆 / 配对 | 翻牌配对英文与中文，记住位置并连击。 |
| 03 | [拼写风暴 · Spell Rush](games/spell/) | 打字 / 拼写 | 看中文，60 秒内敲出英文单词。 |
| 04 | [贪吃词蛇 · Word Snake](games/snake/) | 街机 / 走位 | 操控词蛇，吃掉与中文匹配的英文编号。 |
| 05 | [单词宾果 · Word Bingo](games/bingo/) | 棋盘 / 眼力 | 听中文，在 5×5 词板上圈英文，连成线 Bingo。 |
| 06 | [词汇决斗 · Word Duel](games/duel/) | 策略 / 回合制 | 答对出招，答错挨打，击败三只怪兽。 |
| 07 | [字母工坊 · Anagram Forge](games/anagram/) | 解谜 / 字母 | 把打乱的字母拼回英文单词。 |
| 08 | [词速赛车 · Word Race](games/race/) | 竞速 / 抢答 | 答对加速，和 AI 赛车手抢第一个冲线。 |
| 09 | [单词猎手 · Word Search](games/search/) | 解谜 / 找词 | 在 10×10 字母矩阵里拖出目标单词。 |
| 10 | [单词侦探 · Word Detective](games/detective/) | 推理 / 线索 | 用有限线索，从四名嫌疑词中找出真凶。 |

![单词流星雨](docs/gameplay.png)

## 系列设计

- **库内导航**：根页面就是 Wordverse 大厅，支持按动作 / 记忆 / 解谜 / 策略 / 竞速筛选，并展示每款游戏的最佳分数。
- **共享词库**：194 个单词，基础 / 进阶 / 高阶三档，中文释义唯一。
- **共享错词本**：任意游戏答错的词都会进入同一个错词本，Wordfall 的「错词回收」可直接复习；答对则移出。
- **系列进度**：所有游戏共享累计对局、累计答对、正确率与最佳分数。
- **共享音效偏好**：静音设置在十款游戏之间保持一致。
- **零依赖**：原生 HTML / CSS / ES Modules，无构建步骤、无 CDN、无外部字体或图片。
- **浏览器存档**：`localStorage` 保存系列进度、各游戏最高分、错词本与音效设置。
- **响应式**：手机、平板、桌面均可玩，支持触屏、键盘与 `prefers-reduced-motion`。

## 运行

ES Modules 需要静态服务器，不能直接双击 `index.html`：

```bash
npx serve .
# 或
python -m http.server
```

在任意静态服务器中打开 `games/wordfall/?demo=1` 可查看 Wordfall 自动演示。

## 测试

```bash
npm test
```

单元测试覆盖：词库唯一性、出题与英文选项、字母打乱、计分与波次、存档安全降级、系列进度。

浏览器冒烟测试：用静态服务器打开 `tests/series-smoke.html`，覆盖大厅筛选、10 款游戏的开始与核心交互、正确答案计分、找词拖拽、侦探指认等 56 项检查。

## 项目结构

```text
wordverse/
├── index.html                 # 系列大厅 / 库内导航
├── styles.css                 # 大厅样式
├── hub.js                     # 大厅筛选、统计、每日一词
├── games/
│   ├── wordfall/              # 01 单词流星雨
│   ├── match/                 # 02 词义连连看
│   ├── spell/                 # 03 拼写风暴
│   ├── snake/                 # 04 贪吃词蛇
│   ├── bingo/                 # 05 单词宾果
│   ├── duel/                  # 06 词汇决斗
│   ├── anagram/               # 07 字母工坊
│   ├── race/                  # 08 词速赛车
│   ├── search/                # 09 单词猎手
│   └── detective/             # 10 单词侦探
├── shared/
│   ├── words.js               # 194 个单词
│   ├── engine.js              # 出题、计分、洗牌、字母打乱
│   ├── storage.js             # localStorage 安全封装
│   ├── progress.js            # 系列进度与各游戏最佳
│   ├── prefs.js               # 共享音效偏好
│   ├── gamekit.js             # 小游戏通用工具
│   ├── audio.js               # WebAudio 合成音效
│   ├── fx.js                  # Canvas 星尘与粒子
│   └── base.css               # 系列共享主题
├── tests/                     # node:test + 浏览器冒烟
└── .github/workflows/test.yml
```

## 开发约定

- 新增单词时保持 `en` 与 `zh` 全局唯一；避免同档位出现近义释义，防止选项歧义。
- 新游戏复用 `shared/gamekit.js`，用 `kit.addMistake()` / `kit.record()` 接入系列错词本与进度。
- 修改计分或出题规则时，先补 `tests/engine.test.js`。
- 游戏不依赖任何外部 URL；音效与图标都本地生成或使用 emoji。

## License

[MIT](LICENSE)
