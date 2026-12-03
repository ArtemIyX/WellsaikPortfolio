import { fileURLToPath } from 'node:url'
import { errorMessage } from '../content/files'
import { auditStaticArtifact } from './audit'
import { readStaticConfig } from './config'

async function main() {
  const [flag, ...extra] = process.argv.slice(2)
  if ((flag && flag !== '--fixture') || extra.length) {
    throw new Error('Usage: tsx scripts/static/audit-cli.ts [--fixture]')
  }
  const profile = flag === '--fixture' ? 'fixture' : 'production'
  const checkout = fileURLToPath(new URL('../..', import.meta.url))
  const { routes, assets, files, reviewRequired } = await auditStaticArtifact(await readStaticConfig(checkout, profile))
  for (const finding of reviewRequired) console.warn('Runtime review required: ' + finding)
  console.info(`${profile} artifact audited (${routes} routes, ${assets} approved media, ${files} files)`)
}

try {
  await main()
} catch (error) {
  console.error(errorMessage(error))
  process.exitCode = 1
}