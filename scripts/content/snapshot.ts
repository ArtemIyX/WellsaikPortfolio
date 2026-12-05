import { createHash } from 'node:crypto'
import { codePointOrder } from './files.ts'
import { readPublishedFiles } from './publication.ts'

export interface GeneratedSnapshot {
  digest: string
  files: ReadonlyMap<string, Buffer>
}

export async function readGeneratedSnapshot(checkout: string, directory: string): Promise<GeneratedSnapshot> {
  const files = await readPublishedFiles(checkout, directory)
  const hash = createHash('sha256')
  // Each null-terminated path is followed by a fixed-length digest of the file bytes.
  for (const [file, bytes] of [...files].sort(([left], [right]) => codePointOrder(left, right))) {
    hash.update(file).update('\0').update(createHash('sha256').update(bytes).digest())
  }
  return { digest: hash.digest('hex'), files }
}
