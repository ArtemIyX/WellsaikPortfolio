import type { InjectionKey } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

export const trackActionNavigationKey: InjectionKey<
  (target: RouteLocationRaw, cancel: () => void) => () => void
> = Symbol('trackActionNavigation')
