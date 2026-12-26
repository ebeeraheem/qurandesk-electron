/**
 * Prints the CHANGELOG.md section for one version: the notes the release
 * workflow publishes on GitHub.
 *
 *   node scripts/release-notes.mjs 0.2.16    (a leading "v" is accepted)
 *   npm run release-notes -- 0.2.16
 *
 * With no argument it uses the version `npm version` is about to create (npm
 * sets npm_new_version for the `preversion` script), else package.json's.
 *
 * Exits non-zero when the section is missing or empty, which is what stops
 * `npm version` and the release workflow from shipping a version with no notes.
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`release-notes: ${message}`)
  process.exit(1)
}

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const version = (process.argv[2] ?? process.env.npm_new_version ?? pkg.version).replace(/^v/, '')
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  fail(`"${version}" is not a version like 1.2.3`)
}

const lines = (await readFile(join(root, 'CHANGELOG.md'), 'utf8')).split(/\r?\n/)

// A section runs from its "## 1.2.3" heading to the next "## " heading.
const heading = /^##\s+\[?v?(\d+\.\d+\.\d+[^\]\s]*)\]?/
const start = lines.findIndex((line) => heading.exec(line)?.[1] === version)
if (start === -1) {
  fail(`CHANGELOG.md has no "## ${version}" section. Add one before releasing ${version}.`)
}
const rest = lines.slice(start + 1)
const end = rest.findIndex((line) => /^##\s/.test(line))
const section = end === -1 ? rest : rest.slice(0, end)

// GitHub shows every newline in a release body as a line break, so join the
// lines of a wrapped paragraph or list item back into one.
const startsBlock = /^\s*([-*+]\s|\d+[.)]\s|#|>|\||```|~~~)/
const unwrapped = []
let inFence = false
for (const line of section) {
  const fence = /^\s*(```|~~~)/.test(line)
  const previous = unwrapped.at(-1)
  const continues = !inFence && !fence && line.trim() && previous?.trim() && !startsBlock.test(line)
  if (continues && !/^\s*(#|```|~~~)/.test(previous)) {
    unwrapped[unwrapped.length - 1] = `${previous} ${line.trim()}`
  } else {
    unwrapped.push(line)
  }
  if (fence) inFence = !inFence
}

const notes = unwrapped.join('\n').trim()
if (!notes) {
  fail(`The "## ${version}" section of CHANGELOG.md is empty.`)
}

console.log(notes)
