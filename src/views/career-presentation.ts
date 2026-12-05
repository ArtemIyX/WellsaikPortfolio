import type { Disclosure } from '@/domain/content/schema'

export function disclosureLabel(disclosure: Disclosure) {
  if (disclosure === 'anonymized') return 'Anonymized'
  if (disclosure === 'restricted') return 'Restricted disclosure'
  return undefined
}

export function roleHeadingId(roleId: string) {
  return 'career-role-' + roleId
}
