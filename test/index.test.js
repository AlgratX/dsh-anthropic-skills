import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { apply, inject, loadBundledSkills, name } from '../index.js'

const packageRoot = dirname(fileURLToPath(new URL('../index.js', import.meta.url)))
const skillsRoot = join(packageRoot, 'skills')

/** Build a plugin context that records what the plugin registers. */
function makeContext() {
  const registered = []
  const sections = []
  const warnings = []
  return {
    ctx: {
      skills: {
        register(skill) {
          registered.push(skill)
          return () => {}
        },
      },
      systemPrompt: {
        section(section) {
          sections.push(section)
          return () => {}
        },
      },
      logger: {
        warn(message) {
          warnings.push(message)
        },
      },
    },
    registered,
    sections,
    warnings,
  }
}

/**
 * Read a one-line frontmatter scalar straight out of the vendored source.
 * Returns undefined for a block scalar, which the folded-scalar test covers.
 */
function readCurrentScalar(frontmatter, key) {
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'))
  assert.notEqual(match, null, `${key} should exist in source frontmatter`)
  const value = match[1].trim()
  if (value.startsWith('|') || value.startsWith('>')) return undefined
  if (value.startsWith('"')) return JSON.parse(value)
  if (value.startsWith("'")) return value.slice(1, -1).replace(/''/g, "'")
  return value
}

/** Split one SKILL.md into frontmatter and body. */
function splitFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  assert.notEqual(match, null, 'vendored SKILL.md should carry frontmatter')
  return { frontmatter: match[1], body: match[2] }
}

/** Write one throwaway skill into a temporary skills tree. */
async function writeSkill(root, directory, frontmatter, body = '# Fixture\n\nInstructions.') {
  const skillDir = join(root, directory)
  await mkdir(skillDir, { recursive: true })
  await writeFile(join(skillDir, 'SKILL.md'), `---\n${frontmatter}\n---\n${body}\n`)
}

test('declares the identity the loader needs', () => {
  assert.equal(name, 'anthropic-skills')
  assert.deepEqual(inject, ['systemPrompt', 'skills'])
})

test('registers every vendored skill with source-accurate metadata', async () => {
  const state = makeContext()
  apply(state.ctx)

  const entries = (await readdir(skillsRoot, { withFileTypes: true }))
    .filter(entry => entry.isDirectory())
    .sort((left, right) => left.name.localeCompare(right.name))

  assert.equal(entries.length, 17)
  assert.equal(state.registered.length, 17)
  assert.deepEqual(state.warnings, [])

  for (const entry of entries) {
    const skillDir = join(skillsRoot, entry.name)
    const raw = await readFile(join(skillDir, 'SKILL.md'), 'utf8')
    const { frontmatter, body } = splitFrontmatter(raw)
    const skill = state.registered.find(candidate => candidate.name === entry.name)

    assert.notEqual(skill, undefined, `${entry.name} should be registered under its directory name`)
    const expected = readCurrentScalar(frontmatter, 'description')
    if (expected !== undefined) {
      assert.equal(skill.description, expected, `${entry.name} description`)
    }
    assert.equal(skill.content, body.trim(), `${entry.name} body`)
    assert.equal(skill.source, 'bundled')
    assert.equal(skill.path, join(skillDir, 'SKILL.md'))
    assert.deepEqual(skill.resourceBase, { kind: 'directory', path: skillDir })
  }
})

test('parses a folded block-scalar description', () => {
  const state = makeContext()
  apply(state.ctx)

  const skill = state.registered.find(candidate => candidate.name === 'discernment-nudge')
  assert.notEqual(skill, undefined)
  assert.ok(skill.description.length > 400, 'the folded description should keep its full text')
  assert.ok(!skill.description.startsWith('>'), 'the block header must not leak into the value')
  assert.match(skill.description, /—/)
})

test('publishes one catalog line per skill at the configured order', () => {
  const state = makeContext()
  apply(state.ctx)

  assert.equal(state.sections.length, 1)
  const [section] = state.sections
  assert.equal(section.name, 'anthropic-skills:catalog')
  assert.equal(section.order, 60)

  const lines = section.text.split('\n').filter(line => line.startsWith('- `'))
  assert.equal(lines.length, 17)
  for (const skill of state.registered) {
    assert.ok(
      lines.some(line => line.startsWith(`- \`${skill.name}\` — `)),
      `${skill.name} should appear in the catalog`,
    )
  }
  assert.match(section.text, /never read a `SKILL\.md` by hand/)
})

test('keeps each catalog line to one sentence', () => {
  const state = makeContext()
  apply(state.ctx)

  const lines = state.sections[0].text.split('\n').filter(line => line.startsWith('- `'))
  for (const line of lines) {
    const summary = line.slice(line.indexOf('— ') + 2)
    assert.ok(summary.length <= 141, `catalog line too long: ${summary.length}`)
    assert.equal(
      summary.indexOf('. '),
      -1,
      `catalog line should stop at the first sentence: ${summary.slice(0, 80)}`,
    )
  }
})

test('honours the configuration switches', () => {
  const skillsOnly = makeContext()
  apply(skillsOnly.ctx, { catalog: false })
  assert.equal(skillsOnly.registered.length, 17)
  assert.deepEqual(skillsOnly.sections, [])

  const catalogOnly = makeContext()
  apply(catalogOnly.ctx, { skills: false })
  assert.deepEqual(catalogOnly.registered, [])
  assert.equal(catalogOnly.sections.length, 1)

  const disabled = makeContext()
  apply(disabled.ctx, { skills: false, catalog: false })
  assert.deepEqual(disabled.registered, [])
  assert.deepEqual(disabled.sections, [])
  assert.deepEqual(disabled.warnings, [])

  const reordered = makeContext()
  apply(reordered.ctx, { order: 120 })
  assert.equal(reordered.sections[0].order, 120)
})

test('warns about broken and duplicate skills instead of failing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'anthropic-skills-'))
  try {
    await writeSkill(root, 'good', 'name: good\ndescription: A usable skill.')
    await mkdir(join(root, 'no-frontmatter'), { recursive: true })
    await writeFile(join(root, 'no-frontmatter', 'SKILL.md'), '# No frontmatter\n')
    await writeSkill(root, 'no-description', 'name: no-description')
    await writeSkill(root, 'empty-body', 'name: empty-body\ndescription: Has no body.', '')
    await writeSkill(root, 'duplicate', 'name: good\ndescription: Reuses a name.')

    const { skills, issues } = loadBundledSkills(root)

    assert.deepEqual(skills.map(skill => skill.name), ['good'])
    assert.equal(issues.length, 4)
    assert.ok(issues.some(message => message.includes('no valid frontmatter')))
    assert.ok(issues.some(message => message.includes('requires non-empty name and description')))
    assert.ok(issues.some(message => message.includes('empty instruction body')))
    assert.ok(issues.some(message => message.includes('duplicates skill name "good"')))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('reports a missing skills directory without throwing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'anthropic-skills-empty-'))
  try {
    const { skills, issues } = loadBundledSkills(join(root, 'absent'))
    assert.deepEqual(skills, [])
    assert.equal(issues.length, 1)
    assert.match(issues[0], /cannot read skills directory/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
