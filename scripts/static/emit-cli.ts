import { fileURLToPath } from 'node:url'
import { errorMessage } from '../content/files'
import { readStaticConfig, type ContentProfile } from './config'
import { emitStaticSite } from './emit'

async function main() {
  const args = process.argv.slice(2)
  if (args.length > 1 || (args[0] !== undefined && args[0] !== '--fixture')) {
    throw new Error('Usage: tsx scripts/static/emit-cli.ts [--fixture]')
  }
  const profile: ContentProfile = args[0] === '--fixture' ? 'fixture' : 'production'
  const checkout = fileURLToPath(new URL('../..', import.meta.url))
  const config = await readStaticConfig(checkout, profile)
  const receipt = await emitStaticSite(config)
  console.log(
    `Emitted ${receipt.routeFiles.length} static routes for ${receipt.basePath} (${profile}).`,
  )
}

void main().catch((error: unknown) => {
  console.error(errorMessage(error))
  process.exitCode = 1
})
