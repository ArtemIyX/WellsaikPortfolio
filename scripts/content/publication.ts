import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { errorMessage, inspectPath, isMissing } from './files.ts'

type Tree = ReadonlyMap<string, Buffer | null>

function errorCode(error: unknown) {
  return error instanceof Error && 'code' in error ? error.code : undefined
}

async function ensureDirectory(checkout: string, directory: string): Promise<void> {
  try {
    await inspectPath(checkout, directory, 'directory')
  } catch (error) {
    if (!isMissing(error)) throw error
    await ensureDirectory(checkout, path.dirname(directory))
    try {
      await mkdir(directory)
    } catch (mkdirError) {
      if (errorCode(mkdirError) !== 'EEXIST') throw mkdirError
    }
    await inspectPath(checkout, directory, 'directory')
  }
}

function processIsAlive(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (errorCode(error) === 'ESRCH') return false
    if (errorCode(error) === 'EPERM') return true
    throw error
  }
}

async function removeClaim(claim: string) {
  try {
    await rmdir(claim)
  } catch (error) {
    if (!isMissing(error)) throw error
  }
}

async function acquireClaim(checkout: string, output: string) {
  const parent = path.dirname(output)
  await ensureDirectory(checkout, parent)
  const prefix = '.' + path.basename(output) + '-publish-'
  const own = prefix + process.pid + '-' + randomUUID()
  const claim = path.join(parent, own)
  await mkdir(claim)
  try {
    // Every contender creates a unique claim before checking for others. A later
    // contender sees the earlier claim, and dead claims can be removed by name.
    for (const entry of await readdir(parent)) {
      if (entry === own || !entry.startsWith(prefix)) continue
      const match = /^([1-9]\d{0,9})-[0-9a-f-]{36}$/.exec(entry.slice(prefix.length))
      const pid = Number(match?.[1])
      if (!match || pid > 0x7fffffff) continue
      const other = path.join(parent, entry)
      if (processIsAlive(pid)) {
        throw new Error(`Another process is publishing generated content: ${output}`)
      }
      await removeClaim(other)
    }
  } catch (error) {
    await removeClaim(claim)
    throw error
  }
  return claim
}

async function readTree(checkout: string, root: string): Promise<Tree | undefined> {
  try {
    await inspectPath(checkout, root, 'directory')
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }

  const tree = new Map<string, Buffer | null>()
  async function visit(relative: string) {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      const key = path.join(relative, entry.name)
      if (entry.isDirectory()) {
        tree.set(key, null)
        await visit(key)
      } else {
        const file = path.join(root, key)
        await inspectPath(checkout, file, 'file')
        tree.set(key, await readFile(file))
      }
    }
  }
  await visit('')
  return tree
}

function generatedTree(files: ReadonlyMap<string, string>): Tree {
  const tree = new Map<string, Buffer | null>()
  for (const [file, contents] of files) {
    const parts = file.split('/')
    const key = parts.join(path.sep)
    for (let index = 1; index < parts.length; index++) {
      tree.set(parts.slice(0, index).join(path.sep), null)
    }
    tree.set(key, Buffer.from(contents))
  }
  return tree
}

async function renameWithRetry(from: string, to: string) {
  const waits = [25, 50, 100, 200]
  for (const wait of [...waits, undefined]) {
    try {
      await rename(from, to)
      return
    } catch (error) {
      const code = errorCode(error)
      if (wait !== undefined && (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY')) {
        await delay(wait)
        continue
      }
      throw new Error(`Unable to rename generated content ${from} to ${to}: ${errorMessage(error)}`, { cause: error })
    }
  }
}

async function syncTree(root: string, temporary: string, existing: Tree | undefined, desired: Tree | undefined) {
  for (const [key, file] of [...(existing ?? [])].reverse()) {
    const next = desired?.get(key)
    if (next !== undefined && (file === null) === (next === null)) continue
    const target = path.join(root, key)
    if (file === null) await rmdir(target)
    else await unlink(target)
  }
  if (!desired) {
    if (existing) await rmdir(root)
    return
  }
  if (!existing) await mkdir(root)
  for (const [key, contents] of desired) {
    const prior = existing?.get(key)
    const target = path.join(root, key)
    if (contents === null) {
      if (prior !== null) await mkdir(target)
    } else if (!prior?.equals(contents)) {
      await writeFile(temporary, contents, { flag: 'wx', flush: true })
      await renameWithRetry(temporary, target)
    }
  }
}

function treesMatch(existing: Tree | undefined, desired: Tree) {
  return existing?.size === desired.size && [...desired].every(([key, next]) => {
    const current = existing.get(key)
    return next === null ? current === null : current?.equals(next)
  })
}

async function recover(checkout: string, output: string, transaction: string, temporary: string) {
  try {
    await inspectPath(checkout, transaction, 'directory')
  } catch (error) {
    if (isMissing(error)) return
    throw error
  }

  const marker = path.join(transaction, 'prepared')
  let prepared = true
  try {
    await inspectPath(checkout, marker, 'file')
  } catch (error) {
    if (!isMissing(error)) throw error
    prepared = false
  }
  if (prepared) {
    try {
      await unlink(temporary)
    } catch (error) {
      if (!isMissing(error)) throw error
    }
    const previous = await readTree(checkout, path.join(transaction, 'previous'))
    await syncTree(output, temporary, await readTree(checkout, output), previous)
    await unlink(marker)
  }
  await rm(transaction, { recursive: true, force: true })
}

async function withGeneratedContent<T>(
  checkout: string,
  output: string,
  operation: (previous: Tree | undefined, transaction: { directory: string; temporary: string; marker: string }) => T,
) {
  const claim = await acquireClaim(checkout, output)
  const directory = path.join(path.dirname(output), '.' + path.basename(output) + '-transaction')
  const temporary = path.join(directory, 'replacement')
  const marker = path.join(directory, 'prepared')
  try {
    await recover(checkout, output, directory, temporary)
    return await operation(await readTree(checkout, output), { directory, temporary, marker })
  } finally {
    await removeClaim(claim)
  }
}

export function readPublishedFiles(checkout: string, output: string): Promise<ReadonlyMap<string, Buffer>> {
  return withGeneratedContent(checkout, output, (tree) => {
    if (!tree) throw new Error(`Generated content is missing: ${output}`)
    const files = new Map<string, Buffer>()
    for (const [file, contents] of tree) {
      if (contents !== null) files.set(file.split(path.sep).join('/'), contents)
    }
    return files
  })
}

export function publishGeneratedContent(
  checkout: string,
  output: string,
  files: ReadonlyMap<string, string>,
) {
  return withGeneratedContent(checkout, output, async (previous, { directory, temporary, marker }) => {
    const desired = generatedTree(files)
    if (treesMatch(previous, desired)) return

    await mkdir(directory)
    // Keep a complete backup until every path has been installed. File renames
    // leave the profile directory in place even when Windows denies moving it.
    try {
      await syncTree(path.join(directory, 'previous'), temporary, undefined, previous)
      await writeFile(marker, '', { flag: 'wx', flush: true })
      await syncTree(output, temporary, previous, desired)
      await unlink(marker)
    } catch (error) {
      try {
        await recover(checkout, output, directory, temporary)
      } catch (restoreError) {
        throw new Error(`Unable to restore the previous generated output at ${directory}: ${errorMessage(restoreError)}`, { cause: error })
      }
      throw error
    }
    await rm(directory, { recursive: true, force: true })
  })
}
