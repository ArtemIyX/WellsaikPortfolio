import { validFocusKey } from '@/app/navigation/session'
import type { Disclosure } from '@/domain/content/schema'

export function disclosureLabel(disclosure: Disclosure) {
  if (disclosure === 'anonymized') return 'Anonymized'
  if (disclosure === 'restricted') return 'Restricted disclosure'
  return undefined
}

export function roleHeadingId(roleId: string) {
  return 'career-role-' + roleId
}

export function careerProjectFocusKey(roleId: string, projectId: string, index: number) {
  const key = 'role-project:' + roleId + ':' + projectId
  return validFocusKey(key) ? key : 'role-project-index:' + roleId + ':' + index
}

export function focusCareerLink(event: MouseEvent) {
  if (
    !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    event.currentTarget instanceof HTMLAnchorElement
  ) event.currentTarget.focus({ preventScroll: true })
}
