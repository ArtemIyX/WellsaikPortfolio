import { parseArgs } from 'node:util'
import { createStaticServer } from './static/server.ts'

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      root: { type: 'string', default: 'node_modules/.cache/portfolio-engine/fixture' },
      base: { type: 'string', default: '/portfolio-engine/' },
      port: { type: 'string', default: '4179' },
    },
  })
  const port = Number(values.port)
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('Expected a valid port')
  createStaticServer({ root: values.root, basePath: values.base }).listen(port, '127.0.0.1')
}
