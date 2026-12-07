import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bumpLocalBuild, readLocalBuild, readLocalBuildSync } from '../scripts/local-build.mjs'

// The local counter only distinguishes builds of the same release; it must not
// touch package.json or the Android version code.
test('local builds increment and survive a missing counter file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bilimusic-build-'))
  const root = pathToFileURL(`${dir}/`)
  try {
    assert.equal(await readLocalBuild(root), 1, 'a missing counter behaves like the first build')
    assert.equal(readLocalBuildSync(root), 1)
    await writeFile(join(dir, 'local-build.json'), '{"build": 7}\n')
    assert.equal(await readLocalBuild(root), 7)
    assert.equal(readLocalBuildSync(root), 7)
    assert.equal(await bumpLocalBuild(root), 8)
    assert.deepEqual(JSON.parse(await readFile(join(dir, 'local-build.json'), 'utf8')), { build: 8 })
    assert.equal(await bumpLocalBuild(root), 9)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('an invalid counter falls back to the first build instead of throwing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bilimusic-build-'))
  const root = pathToFileURL(`${dir}/`)
  try {
    for (const contents of ['{"build": 0}', '{"build": "x"}', 'not json']) {
      await writeFile(join(dir, 'local-build.json'), contents)
      assert.equal(readLocalBuildSync(root), 1)
      assert.equal(await readLocalBuild(root), 1)
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
