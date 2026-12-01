/**
 * Anthropic Agent Skills for DeepSeek Harness.
 *
 * Brings the skill collection published at github.com/anthropics/skills to
 * dsh: every bundled skill is registered as a runtime skill on `ctx.skills`,
 * and a short catalog section is registered on `ctx.systemPrompt` so the agent
 * knows what is available from the first request.
 *
 * The plugin imports nothing but Node builtins. A third-party plugin cannot
 * rely on `@deepseek-ai/*` packages resolving from its own directory — they are
 * nested inside the dsh installation — so both registries are reached through
 * `ctx` alone.
 *
 * @module dsh-anthropic-skills
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'anthropic-skills'

/** The prompt and skill registries this plugin registers into. */
export const inject = ['systemPrompt', 'skills']

const packageRoot = dirname(fileURLToPath(import.meta.url))

/** Directory holding one subdirectory per bundled skill. */
export const skillsDirectory = resolve(packageRoot, 'skills')

/**
 * Prompt order of the catalog section. dsh reserves -1000 for the harness
 * identity, 0 for the deployment persona, and 1000–1900 for tool guidance, so
 * 60 puts the catalog after the persona and after the Superpowers methodology
 * (order 50) but still ahead of the tools it points at.
 */
const DEFAULT_ORDER = 60

/** Plugin configuration defaults. */
const DEFAULTS = {
  skills: true,
  catalog: true,
  order: DEFAULT_ORDER,
}

/**
 * Longest catalog summary, in characters. `discernment-nudge` and `docx` carry
 * first sentences well past this; truncating them keeps the section near 600
 * tokens without hiding which skill is which.
 */
const CATALOG_LINE_LIMIT = 140

/**
 * Split a `SKILL.md` into its frontmatter block and body.
 * @param content - the raw file text.
 * @returns the frontmatter text (empty when absent) and the trimmed body.
 */
function splitFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (match === null) return { frontmatter: '', body: content.trim() }
  return { frontmatter: match[1], body: match[2].trim() }
}

/** Count the leading ASCII spaces on one YAML line. */
function leadingSpaces(line) {
  return line.length - line.trimStart().length
}

/**
 * Parse a YAML block-scalar header from a value such as `>-`, `|+`, or `>2-`.
 * @returns the scalar controls, or undefined for an ordinary scalar.
 */
function parseBlockHeader(value) {
  const match = value.match(/^([|>])(?:(?:([1-9])([+-]?))|(?:([+-])([1-9]?)))?(?:\s+#.*)?$/)
  if (match === null) return undefined
  return {
    style: match[1],
    indentation: Number(match[2] || match[5] || 0),
    chomping: match[3] || match[4] || '',
  }
}

/** Fold non-empty YAML lines while preserving paragraph and indented breaks. */
function foldBlockLines(lines, moreIndented) {
  let value = ''
  for (let index = 0; index < lines.length;) {
    if (lines[index] === '') {
      let end = index
      while (end < lines.length && lines[end] === '') end += 1
      value += '\n'.repeat(end - index)
      index = end
      continue
    }

    value += lines[index]
    const next = index + 1
    if (next < lines.length && lines[next] !== '') {
      value += moreIndented[index] || moreIndented[next] ? '\n' : ' '
    }
    index = next
  }
  return value
}

/**
 * Read one top-level YAML block scalar and return the next unconsumed line.
 * This deliberately implements only the scalar semantics skill metadata needs,
 * while covering literal/folded styles, indentation indicators, and chomping.
 */
function readBlockScalar(lines, start, header) {
  let end = start
  while (end < lines.length && (lines[end].trim() === '' || lines[end].startsWith(' '))) {
    end += 1
  }

  const rawLines = lines.slice(start, end)
  const firstContent = rawLines.find(line => line.trim() !== '')
  const indentation = header.indentation || (firstContent === undefined ? 1 : leadingSpaces(firstContent))

  for (const line of rawLines) {
    if (line.trim() !== '' && leadingSpaces(line) < indentation) {
      throw new Error('invalid block-scalar indentation')
    }
  }

  const contentLines = rawLines.map(line => line.trim() === '' ? '' : line.slice(indentation))
  const moreIndented = rawLines.map(line => line.trim() !== '' && leadingSpaces(line) > indentation)
  const hasContent = contentLines.some(line => line !== '')
  let value = header.style === '|'
    ? contentLines.join('\n')
    : foldBlockLines(contentLines, moreIndented)

  if (rawLines.length > 0) value += '\n'
  if (header.chomping === '-') {
    value = value.replace(/\n+$/, '')
  } else if (header.chomping !== '+') {
    value = hasContent ? `${value.replace(/\n+$/, '')}\n` : ''
  }

  return { value, nextLine: end }
}

/** Parse one quoted or plain YAML scalar. */
function parseInlineScalar(value) {
  if (value.startsWith('"')) {
    if (!value.endsWith('"')) throw new Error('unterminated double-quoted scalar')
    return JSON.parse(value)
  }
  if (value.startsWith("'")) {
    if (!value.endsWith("'")) throw new Error('unterminated single-quoted scalar')
    return value.slice(1, -1).replace(/''/g, "'")
  }
  return value.replace(/\s+#.*$/, '').trim()
}

/**
 * Read the scalar frontmatter keys a skill declares. Besides the usual one-line
 * metadata, support YAML literal and folded block scalars so a future vendored
 * release cannot silently turn `description: |-` into the literal `|-`.
 * @param frontmatter - the frontmatter text.
 * @returns the parsed string values by key.
 */
function parseFrontmatter(frontmatter) {
  const fields = {}
  const lines = frontmatter.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/)
    if (match === null) continue

    const rawValue = match[2].trim()
    const block = parseBlockHeader(rawValue)
    if (block !== undefined) {
      const parsed = readBlockScalar(lines, index + 1, block)
      fields[match[1]] = parsed.value
      index = parsed.nextLine - 1
      continue
    }

    if (rawValue !== '') fields[match[1]] = parseInlineScalar(rawValue)
  }
  return fields
}

/**
 * Load every skill under one directory.
 *
 * Exported so a test can point it at a fixture tree instead of the vendored
 * collection; `apply` always passes the package's own `skills` directory.
 *
 * @param directory - the directory holding one subdirectory per skill.
 * @returns one entry per readable skill directory.
 */
export function loadBundledSkills(directory = skillsDirectory) {
  const skills = []
  const issues = []
  let entries
  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch (error) {
    issues.push(`cannot read skills directory ${directory}: ${error instanceof Error ? error.message : String(error)}`)
    return { skills, issues }
  }

  const seen = new Map()
  entries.sort((left, right) => left.name.localeCompare(right.name))
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const skillDir = join(directory, entry.name)
    const skillPath = join(skillDir, 'SKILL.md')
    let raw
    try {
      raw = readFileSync(skillPath, 'utf8')
    } catch (error) {
      issues.push(`cannot read ${skillPath}: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }

    const { frontmatter, body } = splitFrontmatter(raw)
    if (frontmatter === '') {
      issues.push(`${skillPath} has no valid frontmatter`)
      continue
    }

    let fields
    try {
      fields = parseFrontmatter(frontmatter)
    } catch (error) {
      issues.push(`cannot parse ${skillPath}: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }

    const skillName = fields.name
    const description = fields.description
    if (skillName === undefined || description === undefined || description === '') {
      issues.push(`${skillPath} requires non-empty name and description fields`)
      continue
    }
    if (body === '') {
      issues.push(`${skillPath} has an empty instruction body`)
      continue
    }
    if (seen.has(skillName)) {
      issues.push(`${skillPath} duplicates skill name "${skillName}" from ${seen.get(skillName)}`)
      continue
    }
    seen.set(skillName, skillPath)

    skills.push({
      name: skillName,
      description,
      ...(fields.whenToUse === undefined ? {} : { whenToUse: fields.whenToUse }),
      content: body,
      source: 'bundled',
      path: skillPath,
      resourceBase: { kind: 'directory', path: skillDir },
    })
  }
  return { skills, issues }
}

/**
 * One catalog line per skill: its name and the first sentence of its
 * description, so the section stays small even though the descriptions are long.
 * A first sentence that overruns the budget is cut at a word boundary — a
 * description is a hint here, and the full text is one `skill` call away.
 * @param skill - a loaded skill.
 * @returns the catalog line.
 */
function catalogLine(skill) {
  const summary = skill.description.replace(/\s+/g, ' ').trim()
  const stop = summary.search(/\.\s/)
  const first = stop === -1 ? summary : summary.slice(0, stop + 1)
  let trimmed = first
  if (first.length > CATALOG_LINE_LIMIT) {
    const cut = first.slice(0, CATALOG_LINE_LIMIT)
    const boundary = cut.lastIndexOf(' ')
    trimmed = `${(boundary > 0 ? cut.slice(0, boundary) : cut).replace(/[,;:—–-]+$/, '')}…`
  }
  return `- \`${skill.name}\` — ${trimmed}`
}

/**
 * Build the catalog section text.
 * @param skills - the loaded skills.
 * @returns the prompt section text.
 */
function buildCatalog(skills) {
  return `## Available Anthropic Agent Skills

This session also carries the Anthropic Agent Skills collection. Each one is
already registered in the skill catalog, so load it with the native \`skill\`
tool using the exact name below — never read a \`SKILL.md\` by hand, and never
prefix the name with a plugin namespace.

${skills.map(catalogLine).join('\n')}

Load a skill when the task clearly matches its description; otherwise keep
working without it.`
}

/**
 * Register the bundled skills and the catalog prompt section.
 * @param ctx - plugin context; every registration is disposed with it.
 * @param config - plugin configuration; unset fields take their defaults.
 */
export function apply(ctx, config) {
  const options = { ...DEFAULTS, ...(config ?? {}) }
  if (!options.skills && !options.catalog) return

  const { skills: bundled, issues } = loadBundledSkills()
  for (const issue of issues) ctx.logger.warn(`anthropic-skills: ${issue}`)

  if (bundled.length === 0) {
    ctx.logger.warn(`anthropic-skills: no valid skills found under ${skillsDirectory}`)
  }

  if (options.skills) {
    for (const skill of bundled) ctx.skills.register(skill)
  }

  if (!options.catalog || bundled.length === 0) return

  ctx.systemPrompt.section({
    name: 'anthropic-skills:catalog',
    order: options.order,
    text: buildCatalog(bundled),
  })
}
