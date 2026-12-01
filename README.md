# dsh-anthropic-skills

English | [中文](README.zh.md)

Anthropic's Agent Skills collection, ported to DeepSeek Harness.

[![npm version](https://img.shields.io/npm/v/dsh-anthropic-skills.svg)](https://www.npmjs.com/package/dsh-anthropic-skills)
[![npm downloads](https://img.shields.io/npm/dm/dsh-anthropic-skills.svg)](https://www.npmjs.com/package/dsh-anthropic-skills)
[![license](https://img.shields.io/npm/l/dsh-anthropic-skills.svg)](https://github.com/AlgratX/dsh-anthropic-skills/blob/main/LICENSE)
[![node](https://img.shields.io/node/v/dsh-anthropic-skills.svg)](https://nodejs.org/)

[Anthropic's Agent Skills](https://github.com/anthropics/skills) are a set of
instructions that teach an agent a specialized workflow — building a deck,
filling a PDF form, authoring an MCP server, designing a poster. This plugin
registers seventeen of them in DeepSeek Harness and rewrites what needs
rewriting so they run against dsh tools instead of another agent's.

## Contents

- [Installation](#installation)
- [What it does](#what-it-does)
- [The skills](#the-skills)
- [Verification](#verification)
- [Configuration](#configuration)
- [Overhead](#overhead)
- [Requirements](#requirements)
- [Upstream and license](#upstream-and-license)

## Installation

```bash
dsh plugin --profile web add dsh-anthropic-skills
```

Or straight from the repository:

```bash
dsh plugin --profile web add "github:AlgratX/dsh-anthropic-skills#main"
```

Restart the client afterwards. The skills appear in the session skill catalog;
the agent loads one on its own when a task matches its description, and you can
ask for one by name.

## What it does

The plugin does two things when the Host starts it.

1. **Registers every bundled skill** on the session's skill registry. Each one
   carries its `SKILL.md` body, its description, and a resource base pointing at
   its own directory, so relative links inside a skill (`./reference/*.md`,
   `scripts/`, `canvas-fonts/`) resolve the way the author intended.
2. **Registers one prompt section** listing the seventeen skills by name and
   purpose. Without it the agent has no way to know the collection exists until
   something else points at it. The section is a catalog, not the instructions:
   the bodies stay on disk and only load when a skill is actually used.

## The skills

| Skill | What it is for |
|---|---|
| `algorithmic-art` | p5.js sketches with seeded randomness and interactive parameters |
| `brand-guidelines` | Applies the Harness palette and type stack to any artifact |
| `canvas-design` | Posters, covers and other static art as PNG or PDF |
| `discernment-nudge` | Two or three follow-up questions that make an answer checkable |
| `doc-coauthoring` | A structured workflow for writing a document with a person |
| `docx` | Create, read and edit Word documents and templates |
| `frontend-design` | Visual direction for new UI and redesigns |
| `humanizer` | Bounded, verifiable delivery: inspect, restate, implement, verify |
| `internal-comms` | Status reports, newsletters, FAQs and the other company formats |
| `mcp-builder` | Author and evaluate an MCP server in Python or TypeScript |
| `pdf` | Merge, split, rotate, watermark, fill forms, OCR |
| `pptx` | Build, edit and read slide decks |
| `skill-creator` | Write a skill, then measure whether it triggers |
| `slack-gif-creator` | Animated GIFs built for Slack's constraints |
| `theme-factory` | Ten ready palettes plus a way to generate another |
| `webapp-testing` | Drive a local web app with Playwright and read what happened |
| `xlsx` | Build and edit spreadsheets with live formulas |

Sixteen come from `anthropics/skills`. `humanizer` comes from dsh-superpowers.
`academy-guide`, `claude-api` and `web-artifacts-builder` are deliberately not
included — see [Upstream and license](#upstream-and-license).

## Verification

The package ships a test suite that asserts the shipped content, not just the
code:

```bash
node --test
```

It checks that all seventeen directories load, that each registered description
and body matches its `SKILL.md` byte for byte, that the one folded block-scalar
description parses whole, that the catalog has exactly one line per skill and
each line stops at its first sentence, that the configuration switches do what
they say, and that a broken or duplicate skill produces a warning instead of
taking the Host down.

## Configuration

| Field | Default | Description |
|---|---|---|
| `skills` | `true` | Register the bundled skills on the session skill registry |
| `catalog` | `true` | Register the prompt section that lists them |
| `order` | `60` | Prompt order of that section |

Set `catalog: false` to keep the skills but hide the catalog, `skills: false` to
publish the catalog over skills registered elsewhere, or both to disable the
plugin without uninstalling it.

## Overhead

The catalog section is about 600 tokens: seventeen lines of name plus first
sentence. It sits at prompt order 60, ahead of the tool guidance and inside the
cached prefix, so it is charged once per session rather than once per turn.

Skill bodies cost nothing until they are loaded. A skill that pulls in
`mcp-builder`'s reference library or `canvas-design`'s font files only pays for
the files it actually reads.

## Requirements

- DeepSeek Harness with the `skills` and `systemPrompt` services — any recent
  build has both.
- Node `^22.19.0 || >=24.0.0` for the test suite and for the two skill scripts
  that shell out.

The skills themselves have their own needs, and they say so where it matters:
`docx`/`pptx`/`xlsx`/`pdf` want Python with `openpyxl`, `python-pptx`,
`pypdf`/`pdfplumber` and `reportlab`; `webapp-testing` wants Playwright;
`canvas-design` and `slack-gif-creator` want Pillow. The agent will install what
it needs or tell you it cannot.

## Upstream and license

Upstream: [anthropics/skills](https://github.com/anthropics/skills), Apache
License 2.0, Copyright 2026 Anthropic, PBC. Each vendored skill keeps its
original `LICENSE.txt`; the package `LICENSE` is the same Apache 2.0 text and
`NOTICE` records what changed.

Three upstream skills are excluded on purpose. `claude-api` is Anthropic SDK
documentation — rewriting its 2,400 mentions of a vendor product would produce
wrong documentation, not ported documentation. `academy-guide` exists to
recommend a specific learning site, and `web-artifacts-builder` targets a
specific hosted artifact runtime; neither has a meaningful counterpart here.

Changes made to the sixteen ported skills:

- Claude-specific product names map onto dsh: `Claude Code` → `DSH`,
  `claude.ai` → `DSH Web`, `Claude app` → `DSH desktop`.
- Claude Code's PascalCase tool names map onto dsh's: `Read`/`Write`/`Edit` →
  `read`/`write`/`edit`, `Bash` → `pwsh`, `Glob`/`Grep` → `glob`/`grep`,
  `Task` → `subagent`, `TodoWrite` → `todo_write`, `WebFetch`/`WebSearch` →
  `web_fetch`/`web_search`.
- `brand-guidelines` was rewritten around the Harness palette and type stack
  instead of another company's.
- `mcp-builder`'s evaluation script posts to the Harness model gateway instead
  of importing the Anthropic SDK, and keeps the same request and response shape.
- `skill-creator`'s evaluation and description-optimization scripts drive
  `dsh headless` instead of the Claude Code CLI.
- `algorithmic-art`'s viewer template uses the Harness palette and Montserrat.
