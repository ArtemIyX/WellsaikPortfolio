import { nextTick, onMounted, onUnmounted, type Ref } from 'vue'
import type { useNavigation } from '@/app/navigation'
import type { NavigationViewState } from '@/app/navigation/session'

const intro = 1.12
const firstProjectStart = 0.88
const stageMarginRem = 3

function progressBetween(value: number, start: number, end: number) {
  return Math.min(1, Math.max(0, (value - start) / (end - start)))
}

function ramp(value: number, start: number, end: number) {
  const progress = progressBetween(value, start, end)
  return progress * progress * (3 - 2 * progress)
}

function scene(host: HTMLElement, saved: NavigationViewState['overviewProjects']) {
  const shell = host.closest('.shell')
  const workspace = host.closest<HTMLElement>('.workspace-scroll')
  const header = shell?.querySelector<HTMLElement>('.shell-header')
  const hero = host.querySelector<HTMLElement>('.hero')
  const identity = hero?.querySelector<HTMLElement>('.identity')
  const cards = [...host.querySelectorAll<HTMLElement>('.featured-projects > article')]
  const careerPanel = host.querySelector<HTMLElement>('.overview-career')
  if (!careerPanel) return
  const career = careerPanel
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const careerStart = cards.length ? intro + cards.length : 0.67
  const hasTimeline = career.querySelector('.overview-career-timeline') !== null
  const travel = careerStart + (hasTimeline ? 1.06 : 0.7)
  let viewport: { root: HTMLElement | null; inset: number; height: number; width: number; rem: number } | undefined
  let requested = 0
  let layoutPending = false
  let focusedLink: HTMLElement | undefined
  let tooTall = false
  let showList = saved === 'list'
  let restore = typeof saved === 'number' ? saved : undefined

  function positionInStage() {
    if (!viewport) return 0
    const { root, inset, height } = viewport
    const top = root ? root.getBoundingClientRect().top + root.clientTop : inset
    return (top - host.getBoundingClientRect().top) / height
  }

  function progress() {
    return Math.max(0, Math.min(1, positionInStage() / travel))
  }

  function render() {
    if (!host.hasAttribute('data-scroll-reveal')) return
    const position = progress() * travel
    const heroRise = ramp(position, 0.03, 0.68)
    const heroDetails = 1 - ramp(position, 0.04, 0.32)
    const enter = ramp(position, 0.08, 0.63)

    host.style.setProperty('--reveal-hero-rise', String(heroRise))
    host.style.setProperty('--reveal-hero-opacity', String(1 - ramp(position, 0.13, 0.63)))
    host.style.setProperty('--reveal-hero-details', String(heroDetails))
    host.style.setProperty('--reveal-hero-pointer', heroDetails > 0.45 ? 'auto' : 'none')
    host.style.setProperty('--reveal-title-enter', String(enter))
    host.style.setProperty('--reveal-compress', String(ramp(position, 0.66, 0.95)))
    host.style.setProperty('--reveal-heading-opacity', String(enter * (1 - ramp(position, 1.06, 1.3))))
    host.style.setProperty('--reveal-progress', String(position / travel))
    const meterEntrance = ramp(position, 0.14, 0.42)
    const meterExit = ramp(position, travel - 0.18, travel - 0.02)
    host.style.setProperty('--reveal-meter-opacity', String(meterEntrance * (1 - meterExit)))

    const careerEntrance = careerStart - 0.1
    const careerTitle = ramp(position, careerEntrance, careerStart + 0.32)
    career.style.setProperty('--reveal-career-title', String(careerTitle))
    career.style.setProperty('--reveal-career-travel', String(progressBetween(position, careerEntrance, travel)))
    career.style.setProperty('--reveal-career-role', String(ramp(position, careerStart + 0.14, careerStart + 0.42)))
    career.style.setProperty('--reveal-pointer', careerTitle > 0.75 ? 'auto' : 'none')
    career.toggleAttribute('data-career-title-settled', careerTitle === 1)
    if (hasTimeline) {
      const timeline = progressBetween(position, careerStart + 0.43, careerStart + 0.95)
      career.style.setProperty('--career-timeline-progress', String(timeline))
    }

    cards.forEach((card, index) => {
      const start = intro + index
      const part = position - start
      const exit = ramp(part, 0.72, 1)
      const firstCard = index === 0
      const entranceStart = firstCard ? firstProjectStart : start
      const entrance = (position - entranceStart) * (firstCard ? 1.25 : 1)
      const lead = ramp(entrance, firstCard ? 0.055 : 0, 0.28)
      const actions = ramp(entrance, 0.26, 0.47)
      card.style.setProperty('--reveal-media', String(lead))
      card.style.setProperty('--reveal-title', String(lead))
      card.style.setProperty('--reveal-summary', String(ramp(entrance, 0.17, 0.4)))
      card.style.setProperty('--reveal-actions', String(actions))
      card.style.setProperty('--reveal-card', String(1 - exit))
      card.style.setProperty('--reveal-exit', String(exit))
      card.style.setProperty('--reveal-card-travel', String(progressBetween(position, entranceStart, start + 1)))
      card.style.setProperty('--reveal-pointer', actions > 0.75 && exit < 0.55 ? 'auto' : 'none')
    })
  }

  function measure() {
    const root = workspace && /^(auto|scroll|overlay)$/.test(getComputedStyle(workspace).overflowY)
      ? workspace
      : null
    const inset = root ? 0 : (header?.offsetHeight ?? 0)
    const height = root?.clientHeight ?? document.documentElement.clientHeight - inset
    const width = host.clientWidth
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
    if (
      viewport?.root !== root || viewport.inset !== inset || viewport.height !== height ||
      viewport.width !== width || viewport.rem !== rem
    ) tooTall = false
    viewport = { root, inset, height, width, rem }

    if (preference.matches || showList || tooTall || height < 36 * rem) {
      host.removeAttribute('data-scroll-reveal')
      return
    }

    host.style.setProperty('--reveal-viewport', `${height / rem}rem`)
    host.style.setProperty('--reveal-inset', `${inset / rem}rem`)
    host.style.setProperty('--reveal-travel', String(travel))
    host.setAttribute('data-scroll-reveal', '')

    // Keep every authored control reachable when a panel cannot fit in the pinned viewport.
    tooTall = (hero?.scrollHeight ?? 0) > height + rem * 0.25 ||
      [...cards, career].some((panel) => panel.offsetHeight > height - stageMarginRem * rem)
    if (tooTall) host.removeAttribute('data-scroll-reveal')
  }

  function schedule(checkLayout = false) {
    layoutPending ||= checkLayout
    if (requested) return
    requested = window.requestAnimationFrame(() => {
      requested = 0
      if (layoutPending) measure()
      layoutPending = false
      restorePosition()
      render()
      showFocusedLink()
    })
  }

  function onScroll() {
    schedule()
  }

  function onResize() {
    schedule(true)
  }

  function restorePosition() {
    if (restore === undefined || !focusedLink || !viewport || !host.hasAttribute('data-scroll-reveal')) return
    const root = viewport.root ?? document.scrollingElement
    if (root) root.scrollTop += (restore * travel - positionInStage()) * viewport.height
    restore = undefined
  }

  function showFocusedLink() {
    const target = focusedLink
    focusedLink = undefined
    if (!target || target !== document.activeElement || !host.hasAttribute('data-scroll-reveal')) return
    if (identity?.contains(target) && host.style.getPropertyValue('--reveal-hero-pointer') === 'none') {
      const root = viewport?.root ?? document.scrollingElement
      if (root && viewport) root.scrollTop -= positionInStage() * viewport.height
      render()
      return
    }

    const panel = target.closest<HTMLElement>('.featured-projects > article, .overview-career')
    if (!panel || panel.style.getPropertyValue('--reveal-pointer') === 'auto') return

    showList = true
    host.removeAttribute('data-scroll-reveal')
    void nextTick(() => target.scrollIntoView({ block: 'nearest' }))
  }

  function revealFocusedLink(event: FocusEvent) {
    const target = event.target
    if (!(target instanceof HTMLElement) || target.tabIndex < 0 || !host.hasAttribute('data-scroll-reveal')) return
    // History restores focus and scroll together. Check the stage after both have been applied.
    focusedLink = target
    schedule()
  }

  const observer = new ResizeObserver(onResize)
  observer.observe(host)
  if (identity) observer.observe(identity)
  observer.observe(career)
  for (const card of cards) observer.observe(card)
  if (header) observer.observe(header)
  if (workspace) observer.observe(workspace)
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  preference.addEventListener('change', onResize)
  measure()
  render()

  function stop() {
    observer.disconnect()
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', onResize)
    preference.removeEventListener('change', onResize)
    if (requested) window.cancelAnimationFrame(requested)
  }

  function positionForNavigation(): NonNullable<NavigationViewState['overviewProjects']> {
    return host.hasAttribute('data-scroll-reveal') ? progress() : 'list'
  }

  return { revealFocusedLink, positionForNavigation, stop }
}

export function useSelectedProjectsReveal(
  section: Readonly<Ref<HTMLElement | null>>,
  navigation: ReturnType<typeof useNavigation>,
) {
  let reveal: ReturnType<typeof scene> | undefined
  onMounted(() => {
    if (section.value && typeof ResizeObserver !== 'undefined' && typeof window.matchMedia === 'function') {
      reveal = scene(section.value, navigation.viewState.overviewProjects)
    }
  })
  onUnmounted(() => reveal?.stop())
  function rememberLink(event: MouseEvent) {
    if (
      event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
      !(event.target instanceof Element)
    ) return
    const link = event.target.closest<HTMLElement>('a[data-focus-key]')
    if (!link) return
    link.focus({ preventScroll: true })
    navigation.setViewState({
      ...navigation.viewState,
      overviewProjects: reveal?.positionForNavigation() ?? 'list',
    })
  }

  return { revealFocusedLink: (event: FocusEvent) => reveal?.revealFocusedLink(event), rememberLink }
}
