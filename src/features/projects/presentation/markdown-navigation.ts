import type { Router } from 'vue-router'

export function navigateMarkdownLink(event: MouseEvent, router: Router | null) {
  if (
    !router || event.defaultPrevented || event.button !== 0 ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  ) return

  if (!(event.target instanceof Element)) return
  const link = event.target.closest('a[href]')
  if (!link || link.hasAttribute('download')) return
  const target = link.getAttribute('target')
  if (target && target !== '_self') return

  const href = link.getAttribute('href')
  const prefix = router.options.history.base.replace(/\/$/, '') + '/'
  // The compiler emits base-prefixed paths only for approved internal routes.
  // Fragment and external links keep their native behavior.
  if (!href || href.startsWith('//') || !href.startsWith(prefix)) return

  event.preventDefault()
  void router.push(href.slice(prefix.length - 1))
}
