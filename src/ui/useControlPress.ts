import { ref } from 'vue'

export function useControlPress() {
  const pressed = ref(false)

  function startPress(event: PointerEvent) {
    if (event.isPrimary && event.button === 0) pressed.value = true
  }

  function endPress(event: PointerEvent) {
    if (event.isPrimary) pressed.value = false
  }

  return {
    pressed,
    pressEvents: {
      pointerdown: startPress,
      pointerup: endPress,
      pointerleave: endPress,
      pointercancel: endPress,
      lostpointercapture: endPress,
    },
  }
}
