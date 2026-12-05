// @vitest-environment node
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { EventEmitter, once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { publishGeneratedContent } from '../../scripts/content/publication'

vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>()
  return { ...original, rename: vi.fn<typeof original.rename>(original.rename) }
})

const realFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
const renameMock = vi.mocked(rename)
const oldFiles = new Map([
  ['catalog.json', 'old catalog'],
  ['project-details/example.json', 'old example'],
  ['retired.json', 'old stale output'],
])
const newFiles = new Map([
  ['catalog.json', 'updated catalog'],
  ['project-details/example.json', 'updated example'],
  ['new.json', 'added output'],
])

function busy() {
  return Object.assign(new Error('File is still busy'), { code: 'EPERM' })
}

describe('generated content publication', () => {
  let checkout: string
  let parent: string
  let output: string
  let transaction: string
  const readOutput = (key: string) => readFile(path.join(output, key), 'utf8')
  const publish = (files: ReadonlyMap<string, string>) => publishGeneratedContent(checkout, output, files)

  beforeEach(async () => {
    renameMock.mockReset()
    renameMock.mockImplementation(realFs.rename)
    checkout = await mkdtemp(path.join(os.tmpdir(), 'portfolio-publication-'))
    parent = path.join(checkout, 'generated')
    output = path.join(parent, 'fixture')
    transaction = path.join(parent, '.fixture-transaction')
    await publish(oldFiles)
  })

  afterEach(async () => {
    await rm(checkout, { recursive: true, force: true })
  })

  it('updates files in place and retries a transient rename failure', async () => {
    const catalog = path.join(output, 'catalog.json')
    let catalogAttempts = 0
    renameMock.mockImplementation(async (source, target) => {
      if (source === output) throw busy()
      if (target === catalog && ++catalogAttempts === 1) throw busy()
      await realFs.rename(source, target)
    })

    await publish(newFiles)
    expect(catalogAttempts).toBe(2)
    await expect(readOutput('catalog.json')).resolves.toBe('updated catalog')
    await expect(readOutput('project-details/example.json')).resolves.toBe('updated example')
    await expect(readOutput('new.json')).resolves.toBe('added output')
    await expect(readOutput('retired.json')).rejects.toThrow('ENOENT')
    expect(await readdir(parent)).toEqual(['fixture'])
  })

  it('restores previous output after a persistent rename failure and permits a retry', async () => {
    const example = path.join(output, 'project-details', 'example.json')
    let exampleAttempts = 0
    renameMock.mockImplementation(async (source, target) => {
      if (target === example) {
        exampleAttempts++
        throw busy()
      }
      await realFs.rename(source, target)
    })

    await expect(publish(newFiles)).rejects.toThrow(`to ${example}: File is still busy`)
    expect(exampleAttempts).toBe(5)
    for (const [file, contents] of oldFiles) await expect(readOutput(file)).resolves.toBe(contents)
    await expect(readOutput('new.json')).rejects.toThrow('ENOENT')
    expect(await readdir(parent)).toEqual(['fixture'])

    renameMock.mockImplementation(realFs.rename)
    await publish(newFiles)
    await expect(readOutput('catalog.json')).resolves.toBe('updated catalog')
  })

  it('recovers the prior generation and an orphan claim after interruption', async () => {
    const child = spawn(process.execPath, ['-e', ''])
    const pid = child.pid
    await once(child, 'close')
    if (pid === undefined) throw new Error('Expected a process ID for the interrupted publisher')
    await mkdir(path.join(parent, `.fixture-publish-${pid}-${randomUUID()}`))
    await cp(output, path.join(transaction, 'previous'), { recursive: true })
    await writeFile(path.join(transaction, 'prepared'), '')
    await writeFile(path.join(transaction, 'replacement'), 'incomplete temporary file')
    await writeFile(path.join(output, 'catalog.json'), 'partly published catalog')
    await writeFile(path.join(output, 'partial.json'), 'partly published file')
    await rm(path.join(output, 'retired.json'))

    await publish(oldFiles)
    for (const [file, contents] of oldFiles) await expect(readOutput(file)).resolves.toBe(contents)
    await expect(readOutput('partial.json')).rejects.toThrow('ENOENT')
    expect(await readdir(parent)).toEqual(['fixture'])
  })

  it('keeps the previous generation when rollback itself is interrupted', async () => {
    const catalog = path.join(output, 'catalog.json')
    const example = path.join(output, 'project-details', 'example.json')
    let catalogInstalled = false
    renameMock.mockImplementation(async (source, target) => {
      if (target === example || (target === catalog && catalogInstalled)) {
        throw Object.assign(new Error('Storage unavailable'), { code: 'EIO' })
      }
      await realFs.rename(source, target)
      if (target === catalog) catalogInstalled = true
    })

    await expect(publish(newFiles)).rejects.toThrow('Unable to restore the previous generated output')
    await expect(readOutput('catalog.json')).resolves.toBe('updated catalog')
    await expect(readFile(path.join(transaction, 'previous', 'catalog.json'), 'utf8')).resolves.toBe('old catalog')

    renameMock.mockImplementation(realFs.rename)
    await publish(oldFiles)
    for (const [file, contents] of oldFiles) await expect(readOutput(file)).resolves.toBe(contents)
    expect(await readdir(parent)).toEqual(['fixture'])
  })

  it('discards an incomplete backup when publication never began', async () => {
    const previous = path.join(transaction, 'previous')
    await mkdir(previous, { recursive: true })
    await writeFile(path.join(previous, 'catalog.json'), 'incomplete backup')

    await publish(oldFiles)
    for (const [file, contents] of oldFiles) await expect(readOutput(file)).resolves.toBe(contents)
    expect(await readdir(parent)).toEqual(['fixture'])
  })

  it('keeps an active claim exclusive across calls in one process', async () => {
    const progress = new EventEmitter()
    const installing = once(progress, 'installing')
    const release = once(progress, 'release')
    renameMock.mockImplementation(async (source, target) => {
      if (target === path.join(output, 'catalog.json')) {
        progress.emit('installing')
        await release
      }
      await realFs.rename(source, target)
    })
    const active = publish(newFiles)
    try {
      await Promise.race([installing, active])
      await expect(publish(oldFiles)).rejects.toThrow('Another process is publishing generated content')
    } finally {
      progress.emit('release')
      await active
    }

    await expect(readOutput('catalog.json')).resolves.toBe('updated catalog')
    expect(await readdir(parent)).toEqual(['fixture'])
  })
})
