// @vitest-environment node
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { build } from 'vite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { publishGeneratedContent } from '../../scripts/content/publication'
import { readGeneratedSnapshot } from '../../scripts/content/snapshot'
import { buildSnapshotPlugin } from '../../vite.config'

describe('generated content snapshots', () => {
  let checkout: string
  let output: string
  const files = new Map([
    ['catalog.json', '{}'],
    ['project-details/sample.json', '{"title":"captured detail"}'],
    ['project-loaders.ts', "export const detail = () => import('./project-details/sample.json')"],
    ['presentation-loaders.ts', "export const presentation = () => import('../../content/Presentation.ts')"],
  ])

  beforeEach(async () => {
    checkout = await mkdtemp(path.join(os.tmpdir(), 'portfolio-snapshot-'))
    output = path.join(checkout, 'src', 'generated', 'fixture')
    await publishGeneratedContent(checkout, output, files)
  })

  afterEach(async () => {
    await rm(checkout, { recursive: true, force: true })
  })

  it('identifies identical file trees across paths and publication order', async () => {
    const snapshot = await readGeneratedSnapshot(checkout, output)
    const second = path.join(checkout, 'second')
    await publishGeneratedContent(checkout, second, new Map([...files].reverse()))
    const copy = await readGeneratedSnapshot(checkout, second)

    expect(copy.digest).toBe(snapshot.digest)
    expect(copy.files.get('project-details/sample.json')?.toString()).toContain('captured detail')
  })

  it.each(['project-details/sample.json', 'project-loaders.ts'])(
    'changes the identity when only %s changes',
    async (file) => {
      const first = await readGeneratedSnapshot(checkout, output)
      await publishGeneratedContent(checkout, output, new Map(files).set(file, 'changed'))
      const second = await readGeneratedSnapshot(checkout, output)

      expect(second.digest).not.toBe(first.digest)
      expect(first.files.get(file)?.toString()).toBe(files.get(file))
      expect(second.files.get(file)?.toString()).toBe('changed')
    },
  )

  it('recovers the committed tree before capturing interrupted publication', async () => {
    const original = await readGeneratedSnapshot(checkout, output)
    const transaction = path.join(path.dirname(output), '.fixture-transaction')
    await mkdir(transaction)
    await cp(output, path.join(transaction, 'previous'), { recursive: true })
    await writeFile(path.join(transaction, 'prepared'), '')
    await writeFile(path.join(output, 'project-details', 'sample.json'), '{"title":"interrupted detail"}')

    const recovered = await readGeneratedSnapshot(checkout, output)

    expect(recovered.digest).toBe(original.digest)
    expect(recovered.files).toEqual(original.files)
  })

  it('bundles captured imports after generated files have been replaced', async () => {
    const snapshot = await readGeneratedSnapshot(checkout, output)
    // The catalog remains current on disk, but the captured loaders and details are gone.
    await publishGeneratedContent(checkout, output, new Map([['catalog.json', '{}']]))
    const presentationDirectory = path.join(checkout, 'src', 'content')
    await mkdir(presentationDirectory)
    await writeFile(path.join(presentationDirectory, 'Presentation.ts'), "export default 'authored presentation'")
    const entry = path.join(checkout, 'index.js')
    await writeFile(entry, `
      import { detail } from '@content/project-loaders'
      import { presentation } from '@content/presentation-loaders'
      Promise.all([detail(), presentation()]).then(console.log)
    `)

    const result = await build({
      root: checkout,
      configFile: false,
      logLevel: 'silent',
      plugins: [buildSnapshotPlugin(output, snapshot.files)],
      build: { write: false, minify: false, rollupOptions: { input: entry } },
    })
    if (!('output' in result)) throw new Error('Expected one Vite bundle')
    const code = result.output.flatMap((file) => file.type === 'chunk' ? [file.code] : []).join('\n')

    expect(code).toContain('captured detail')
    expect(code).toContain('authored presentation')
  })
})
