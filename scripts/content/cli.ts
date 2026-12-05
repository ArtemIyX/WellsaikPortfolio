import { fileURLToPath } from 'node:url'
import { buildContent } from './build'
import { errorMessage } from './files'

async function main() {
  const [command, flag, ...unknown] = process.argv.slice(2)
  if ((command !== 'validate' && command !== 'generate') || (flag && flag !== '--fixture') || unknown.length) {
    throw new Error('Usage: tsx scripts/content/cli.ts validate|generate [--fixture]')
  }
  const checkout = fileURLToPath(new URL('../..', import.meta.url))
  const profile = flag === '--fixture' ? 'fixture' : 'production'
  const result = await buildContent(checkout, profile, command)
  for (const warning of result.warnings) console.warn(warning)
  console.info(`${profile} content ${command === 'generate' ? 'generated' : 'validated'} (${result.projects} projects, ${result.assets} assets)`)
}

try {
  await main()
} catch (error) {
  console.error(errorMessage(error))
  process.exitCode = 1
}
