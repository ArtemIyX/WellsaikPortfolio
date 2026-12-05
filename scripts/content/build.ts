import { mkdir, mkdtemp, readdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { type ContentProfile, errorMessage, inspectPath, isMissing } from './files'
import { prepareOutputs } from './outputs'
import { collectRegistry } from './registry'

async function createOutputDirectory(checkout: string, directory: string) {
  try {
    await inspectPath(checkout, directory, 'directory')
  } catch (error) {
    if (!isMissing(error)) throw error
    await createOutputDirectory(checkout, path.dirname(directory))
    try {
      await mkdir(directory)
    } catch (mkdirError) {
      if (!(mkdirError instanceof Error && 'code' in mkdirError && mkdirError.code === 'EEXIST')) {
        throw mkdirError
      }
    }
    await inspectPath(checkout, directory, 'directory')
  }
}

async function matchesOutput(
  checkout: string,
  directory: string,
  files: ReadonlyMap<string, string>,
) {
  try {
    await inspectPath(checkout, directory, 'directory')
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }

  let remaining = files.size
  async function matches(relative: string): Promise<boolean> {
    const current = path.join(directory, relative)
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const key = relative ? `${relative}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!(await matches(key))) return false
      } else {
        const expected = files.get(key)
        if (!entry.isFile() || expected === undefined) return false
        if ((await readFile(path.join(directory, key), 'utf8')) !== expected) return false
        remaining--
      }
    }
    return true
  }

  return (await matches('')) && remaining === 0
}

async function publish(checkout: string, output: string, files: ReadonlyMap<string, string>) {
  const parent = path.dirname(output)
  await createOutputDirectory(checkout, parent)

  const lock = output + '.lock'
  try {
    await mkdir(lock)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      throw new Error(`Another process is publishing generated content: ${output}`)
    }
    throw error
  }

  try {
    if (await matchesOutput(checkout, output, files)) return

    const temporary = await mkdtemp(path.join(parent, '.content-'))
    const staged = path.join(temporary, 'staged')
    const backup = path.join(temporary, 'previous')
    let preserveBackup = false
    try {
      await mkdir(staged)
      for (const [file, value] of files) {
        const target = path.join(staged, file)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, value, 'utf8')
      }

      let hadPrevious = false
      try {
        await inspectPath(checkout, output, 'directory')
        await rename(output, backup)
        hadPrevious = true
      } catch (error) {
        if (!isMissing(error)) throw error
      }

      try {
        await rename(staged, output)
      } catch (error) {
        if (hadPrevious) {
          try {
            await rename(backup, output)
          } catch (restoreError) {
            preserveBackup = true
            throw new Error(`Unable to restore the previous generated output at ${backup}: ${errorMessage(restoreError)}`)
          }
        }
        throw error
      }
    } finally {
      if (!preserveBackup) await rm(temporary, { recursive: true, force: true })
    }
  } finally {
    await rmdir(lock)
  }
}

export async function buildContent(
  checkout: string,
  profile: ContentProfile,
  command: 'validate' | 'generate',
) {
  const { registry, paths, warnings } = await collectRegistry(checkout, profile)
  const files = await prepareOutputs(checkout, paths, registry)
  if (command === 'generate') await publish(checkout, paths.output, files)
  return { projects: registry.projects.length, assets: registry.assets.length, warnings }
}
