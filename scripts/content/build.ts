import type { ContentProfile } from './files'
import { prepareOutputs } from './outputs'
import { publishGeneratedContent } from './publication'
import { collectRegistry } from './registry'

export async function buildContent(
  checkout: string,
  profile: ContentProfile,
  command: 'validate' | 'generate',
) {
  const { registry, paths, warnings } = await collectRegistry(checkout, profile)
  const files = await prepareOutputs(checkout, paths, registry)
  if (command === 'generate') await publishGeneratedContent(checkout, paths.output, files)
  return { projects: registry.projects.length, assets: registry.assets.length, warnings }
}
