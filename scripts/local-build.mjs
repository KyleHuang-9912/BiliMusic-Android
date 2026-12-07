// Local build counter for the visible version ("0.4.5.2").
//
// CI keeps its own `BILIMUSIC_BUILD_NUMBER`; this counter only distinguishes
// local builds of the same release, so it never changes the Android version code
// or the iOS bundle version. Bump it after a change with:
//   npm run version:bump
import { readFile, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = new URL('../local-build.json', import.meta.url)

export function readLocalBuildSync(root = new URL('../', import.meta.url)) {
  try {
    const value = Number(JSON.parse(readFileSync(new URL('local-build.json', root), 'utf8')).build)
    return Number.isInteger(value) && value > 0 ? value : 1
  } catch {
    return 1
  }
}

export async function readLocalBuild(root = new URL('../', import.meta.url)) {
  try {
    const value = Number(JSON.parse(await readFile(new URL('local-build.json', root), 'utf8')).build)
    return Number.isInteger(value) && value > 0 ? value : 1
  } catch {
    return 1
  }
}

export async function bumpLocalBuild(root = new URL('../', import.meta.url)) {
  const build = (await readLocalBuild(root)) + 1
  await writeFile(new URL('local-build.json', root), `${JSON.stringify({ build }, null, 2)}\n`)
  return build
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const build = await bumpLocalBuild()
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  console.log(`${pkg.version}.${build}`)
}
