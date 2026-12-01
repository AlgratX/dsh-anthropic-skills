# dsh-anthropic-skills

[English](README.md) | 中文

Anthropic 的 Agent Skills 集合，移植到 DeepSeek Harness。

[![npm version](https://img.shields.io/npm/v/dsh-anthropic-skills.svg)](https://www.npmjs.com/package/dsh-anthropic-skills)
[![npm downloads](https://img.shields.io/npm/dm/dsh-anthropic-skills.svg)](https://www.npmjs.com/package/dsh-anthropic-skills)
[![license](https://img.shields.io/npm/l/dsh-anthropic-skills.svg)](https://github.com/AlgratX/dsh-anthropic-skills/blob/main/LICENSE)
[![node](https://img.shields.io/node/v/dsh-anthropic-skills.svg)](https://nodejs.org/)

[Anthropic 的 Agent Skills](https://github.com/anthropics/skills) 是一组教
agent 做专门工作的说明书——做幻灯片、填 PDF 表单、写 MCP 服务器、设计海报。
这个插件把其中十七个注册进 DeepSeek Harness，并把需要改写的地方改写掉，让它们
调用 dsh 的工具而不是别的 agent 的工具。

## 目录

- [安装](#安装)
- [它做了什么](#它做了什么)
- [技能清单](#技能清单)
- [验证](#验证)
- [配置](#配置)
- [开销](#开销)
- [依赖](#依赖)
- [上游与许可](#上游与许可)

## 安装

```bash
dsh plugin --profile web add dsh-anthropic-skills
```

或者直接从仓库安装：

```bash
dsh plugin --profile web add "github:AlgratX/dsh-anthropic-skills#main"
```

装完重启客户端。技能会出现在会话的技能目录里，任务匹配描述时 agent 会自己加载，
你也可以直接点名要它用。

## 它做了什么

Host 启动这个插件时做两件事。

1. **把每个内置技能注册进会话的技能注册表。** 每个技能带着自己的 `SKILL.md`
   正文、描述，以及一个指向自身目录的资源根，所以技能内部的相对链接
   （`./reference/*.md`、`scripts/`、`canvas-fonts/`）按作者的意图解析。
2. **注册一段提示词段落**，按名字和用途列出这十七个技能。没有这段，agent 无从
   知道这套东西存在，除非别处提到它。这段只是目录，不是说明书本身：正文留在
   磁盘上，真正用某个技能时才读。

## 技能清单

| 技能 | 用途 |
|---|---|
| `algorithmic-art` | 带随机种子和可调参数的 p5.js 生成艺术 |
| `brand-guidelines` | 把 Harness 的色板和字体栈套到任意产物上 |
| `canvas-design` | 海报、封面等静态视觉，输出 PNG 或 PDF |
| `discernment-nudge` | 两三个让答案可核验的追问 |
| `doc-coauthoring` | 和人一起写文档的结构化流程 |
| `docx` | 创建、读取、编辑 Word 文档与模板 |
| `frontend-design` | 新界面与改版的视觉方向 |
| `humanizer` | 有边界、可验证的交付：先看清、再复述、再实现、再验证 |
| `internal-comms` | 周报、内部通讯、FAQ 等公司文体 |
| `mcp-builder` | 用 Python 或 TypeScript 写并评估一个 MCP 服务器 |
| `pdf` | 合并、拆分、旋转、水印、填表单、OCR |
| `pptx` | 制作、编辑、读取幻灯片 |
| `skill-creator` | 写一个技能，再测量它会不会被触发 |
| `slack-gif-creator` | 按 Slack 的限制做动图 |
| `theme-factory` | 十套现成配色，外加自己生成一套的方法 |
| `webapp-testing` | 用 Playwright 驱动本地网页并读回结果 |
| `xlsx` | 制作和编辑带实时公式的表格 |

其中十六个来自 `anthropics/skills`，`humanizer` 来自 dsh-superpowers。
`academy-guide`、`claude-api`、`web-artifacts-builder` 三个是刻意不收的，理由见
[上游与许可](#上游与许可)。

## 验证

包里带了一套断言「内容」而不只是「代码」的测试：

```bash
node --test
```

它会检查十七个目录是否都能加载、每个注册出来的描述和正文是否与 `SKILL.md`
逐字一致、唯一那个折叠块标量描述是否完整解析、目录是否每个技能恰好一行且每行
停在第一句、配置开关是否按声明的行为生效，以及坏掉或重名的技能是否只产生告警
而不会把 Host 拖垮。

## 配置

| 字段 | 默认值 | 说明 |
|---|---|---|
| `skills` | `true` | 是否把内置技能注册进会话技能注册表 |
| `catalog` | `true` | 是否注册列出它们的提示词段落 |
| `order` | `60` | 该段落的提示词顺序 |

`catalog: false` 保留技能但隐藏目录；`skills: false` 只发目录、技能由别处提供；
两个都关等于停用插件而不卸载。

## 开销

目录段在 800 token 以内：十七行「名字 + 截短的第一句」。它排在提示词顺序 60，位于工具说明
之前、缓存前缀之内，所以每个会话计一次，不是每轮计一次。

技能正文在没被加载前不花 token。像 `mcp-builder` 的参考文档库或
`canvas-design` 的字体文件这种，只在实际读到的那部分上付费。

## 依赖

- 带 `skills` 与 `systemPrompt` 两个服务的 DeepSeek Harness——近期版本都有。
- Node `^22.19.0 || >=24.0.0`，供测试和两个会调子进程的技能脚本使用。

技能本身各有各的要求，该说明的地方都写明了：`docx`/`pptx`/`xlsx`/`pdf` 需要装了
`openpyxl`、`python-pptx`、`pypdf`/`pdfplumber`、`reportlab` 的 Python；
`webapp-testing` 需要 Playwright；`canvas-design` 和 `slack-gif-creator` 需要
Pillow。缺什么 agent 会自己装，装不上会告诉你。

## 上游与许可

上游：[anthropics/skills](https://github.com/anthropics/skills)，Apache License
2.0，Copyright 2026 Anthropic, PBC。每个移植过来的技能保留原 `LICENSE.txt`；
包的 `LICENSE` 是同一份 Apache 2.0 文本，`NOTICE` 记录了改了什么。

三个上游技能刻意不收。`claude-api` 是 Anthropic SDK 的文档——把其中 2400 处某个
厂商产品的名字改掉，产出的是错误的文档，而不是移植后的文档。`academy-guide`
的用途就是推荐某个学习站点，`web-artifacts-builder` 面向某个特定的托管产物
运行时；这两个在这里都没有对应的东西。

对十六个移植技能所做的改动：

- Claude 专属产品名映射到 dsh：`Claude Code` → `DSH`，`claude.ai` → `DSH Web`，
  `Claude app` → `DSH desktop`。
- Claude Code 的 PascalCase 工具名映射到 dsh 的：`Read`/`Write`/`Edit` →
  `read`/`write`/`edit`，`Bash` → `pwsh`，`Glob`/`Grep` → `glob`/`grep`，
  `Task` → `subagent`，`TodoWrite` → `todo_write`，`WebFetch`/`WebSearch` →
  `web_fetch`/`web_search`。
- `brand-guidelines` 整篇改写成 Harness 的色板与字体栈，而不是另一家公司的。
- `mcp-builder` 的评估脚本改为向 Harness 模型网关发请求，不再 import
  Anthropic SDK，请求与响应形状保持不变。
- `skill-creator` 的评估与描述优化脚本改为驱动 `dsh headless`，不再驱动
  Claude Code CLI。
- `algorithmic-art` 的预览模板改用 Harness 色板与 Montserrat。
