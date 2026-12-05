export function focusProjectLink(event: MouseEvent) {
  if (
    !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    event.currentTarget instanceof HTMLAnchorElement
  ) event.currentTarget.focus({ preventScroll: true })
}
