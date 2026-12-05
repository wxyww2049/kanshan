# 看山看世界

一个以知乎吉祥物 **刘看山** 为主角的移动端阅读 + 对话 Demo：在手机上像刷知乎一样浏览精选问答，随时把看山叫出来提问、让它用定制音色朗读、甚至听它记住你读过的内容。

- 后端：**纯 Python 标准库**（无任何第三方依赖），作为同源网关代理知乎开放平台与阿里云百炼
- 前端：原生 JavaScript 单页应用 + Web Components（含 3D 看山）

---

## 目录

- [功能展示](#功能展示)
- [技术架构](#技术架构)
- [目录结构](#目录结构)
- [快速开始](#快速开始)
- [配置说明](#配置说明)
- [数据说明](#数据说明)
- [常见问题](#常见问题)
- [素材与版权](#素材与版权)

---

## 功能展示

| 功能 | 说明 |
| --- | --- |
| 📖 知乎阅读 | 「推荐 / 关注 / 热榜 / 发现」四个信息流，精选知乎问答摘要 |
| 🔍 搜索 | 搜索问题、话题、知友 |
| 💬 看山对话 | 点按提问、长按说话，或选中任意文字直接问看山；回答带引用 |
| 🎙️ 语音朗读 | 看山用**定制音色**朗读回答（DashScope TTS） |
| 🎤 语音输入 | 语音转文字提问（DashScope ASR） |
| ✏️ 划线与笔记 | 选中文字可划线、记笔记、就地提问 |
| 🧠 记忆 | 看山记住你读过的内容，支持「总结 / 回顾」 |
| 🔐 登录 | 知乎 OAuth 登录 + 演示账号两种方式 |
| 🐻 3D 吉祥物 | 可拖动、可收起，电脑端支持 Shift+鼠标/方向键转动的 3D 刘看山 |

> 品牌素材（刘看山 3D 模型 / 帧动画 / 贴图）、Unsplash 配图、引导语音均已包含在仓库内，开箱即可看到完整效果。

---

## 技术架构

```
浏览器（前端 SPA，dist/）
        │  /api/*
        ▼
run.py ── 读取 config.yaml → 环境变量
        │
        ├── 静态文件服务（dist/）
        └── 复用 server/api.py 的后端逻辑
                │
                ├── 知乎开放平台  developer.zhihu.com（搜索/热榜/回答/内容详情/知乎直答）
                └── 阿里云百炼      dashscope.aliyuncs.com（TTS / ASR）
```

| 能力 | 数据源 | 说明 |
| --- | --- | --- |
| 搜索 / 热榜 / 回答 | 知乎开放平台 `zhihu_search` / `hot_list` / `question_answers` | 返回**摘要** |
| 读原文全文 | 知乎开放平台 `content_detail` | 仅对 `KANSHAN_PUBLIC_READS` 白名单开放 |
| 看山对话 | 知乎「知乎直答」`zhida-agent` | 流式返回 |
| 语音朗读 | DashScope `qwen-audio-3.1-tts-plus` | 需 `KANSHAN_TTS_VOICE_ID` |
| 语音转写 | DashScope `qwen3-asr-flash` | |

---

## 目录结构

```
kanshan-demo/
├── run.py          # 一键启动脚本（读 config.yaml → 起服务）
├── config.yaml     # ★ 你唯一需要修改的文件（密钥 / 配置）
├── server/
│   └── api.py      # 后端网关（纯标准库，原样保留）
├── dist/           # 前端静态文件
│   ├── index.html  # 入口
│   ├── *.js        # 各功能模块
│   ├── data/       # 预抓取的知乎摘要（离线种子/兜底）
│   ├── mascot/     # 刘看山品牌素材（3D/帧动画/贴图）
│   ├── photos/     # Unsplash 配图
│   └── audio/      # 引导语音
└── .gitignore
```

---

## 快速开始

### 前置要求

- Python **3.9+**（推荐 3.11 / 3.12），无需安装任何 pip 依赖

### 1. 获取密钥

| 密钥 | 用途 | 申请地址 |
| --- | --- | --- |
| `ZHIHU_ACCESS_SECRET` | 知乎开放平台访问密钥（搜索/热榜/对话） | https://developer.zhihu.com |
| `DASHSCOPE_API_KEY` | 阿里云百炼（语音朗读 / 语音转写） | https://bailian.console.aliyun.com |

> 没有密钥也能启动：前端会用仓库内置的离线种子数据渲染信息流，但「搜索 / 看山对话 / 语音」等联网功能不可用。

### 2. 填写配置

编辑 `config.yaml`，至少填入：

```yaml
ZHIHU_ACCESS_SECRET: "你的知乎开放平台密钥"
DASHSCOPE_API_KEY:   "你的阿里云百炼密钥"
```

想完整体验登录、对话、语音，再补充一个演示账号：

```yaml
DEMO_TEST_ACCOUNT:   "demo"
DEMO_TEST_PASSWORD:  "你自己设置的密码"
```

### 3. 一键启动

```bash
python3 run.py
```

### 4. 打开浏览器

访问 **http://localhost:8000**，用你设置的演示账号登录即可体验。

> 若 OAuth 登录时知乎回调地址不是你本机，请同步修改 `config.yaml` 里的 `ZHIHU_OAUTH_REDIRECT_URI` 和 `KANSHAN_HOME`。

---

## 配置说明

`config.yaml` 中的全部字段（标 ★ 为必填）：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `ZHIHU_ACCESS_SECRET` | ★ | 知乎开放平台访问密钥 |
| `DASHSCOPE_API_KEY` | ★ | 阿里云百炼 API Key（TTS/ASR） |
| `ZHIHU_OAUTH_APP_ID` | | 知乎 OAuth 应用 ID |
| `ZHIHU_OAUTH_APP_KEY` | | 知乎 OAuth 应用 Key |
| `ZHIHU_OAUTH_REDIRECT_URI` | | OAuth 回调地址 |
| `DEMO_TEST_ACCOUNT` | | 演示账号名 |
| `DEMO_TEST_PASSWORD` | | 演示账号密码 |
| `DEMO_TEST_NAME` | | 演示账号显示名（默认「看山体验官」） |
| `KANSHAN_TTS_VOICE_ID` | | 看山定制音色 ID（不填则禁用语音朗读） |
| `KANSHAN_SESSION_KEY` | | 会话签名种子（留空自动生成） |
| `KANSHAN_HOME` | | 前端首页地址 |
| `KANSHAN_PUBLIC_READS` | | 允许读取全文的团队作品 URL（空格分隔） |
| `KANSHAN_PORT` | | 服务端口（默认 8000） |

> 记忆数据库默认存于 `server/data/memories.sqlite3`，无需手动配置。

---

## 数据说明

`dist/data/*.json` 是**预抓取的知乎回答摘要**（119 条，共 86 组策划搜索词），来自知乎开放平台 `zhihu_search` 接口，字段 `textKind` 均为 `excerpt`（不含全文）。

- 配置了 `ZHIHU_ACCESS_SECRET` 时，搜索 / 热榜 / 回答列表会**优先实时调用知乎 API**；
- 未配置密钥或接口失败时，前端自动**回退到这份离线种子数据**，保证 Demo 永远能打开。

---

## 常见问题

**Q：启动后信息流能看，但搜索/对话报「知乎开放平台凭据尚未配置」？**
A：`config.yaml` 里没填或填错 `ZHIHU_ACCESS_SECRET`。

**Q：语音朗读 / 语音输入不可用？**
A：检查 `DASHSCOPE_API_KEY`；语音朗读还需 `KANSHAN_TTS_VOICE_ID`。

**Q：提示「请先登录后再体验」？**
A：对话、语音、记忆等功能需要登录。在 `config.yaml` 配置 `DEMO_TEST_ACCOUNT` / `DEMO_TEST_PASSWORD`，然后用它登录。

**Q：知乎接口报「今日免费额度已用完」？**
A：知乎开放平台各接口有每日免费额度，次日自动恢复。

---

## 素材与版权

- **刘看山品牌素材**（`dist/mascot/`、`dist/zhihu.svg`、`dist/wordmark.svg`）：知乎品牌资产，仅限本项目演示使用，请遵守知乎相关品牌规范。
- **配图**（`dist/photos/`）：来自 [Unsplash](https://unsplash.com)，遵循 Unsplash License，署名见 `dist/photos/credits.txt`。
- **知乎内容**（`dist/data/`）：知乎开放平台返回的公开问答摘要，版权归原作者所有。

> 使用本项目前，请确认你已取得相应接口与素材的授权。

---

## 免责声明

本项目为技术演示用途，不构成对知乎、阿里云或任何第三方服务/品牌/内容的官方授权。请自行遵守相关平台的服务条款与数据合规要求。
