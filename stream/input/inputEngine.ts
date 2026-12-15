import { create } from "zustand"
import { useKeyBindings } from "../../hooks/useKeyBindings"
import { useStreamStats, type KeyEvent } from "@/stream"

interface InputState {
  pressedKeys: Set<string>
  started: boolean

  start: () => void
  stop: () => void
  reset: () => void
}

export const formatKey = (code: string): string => {
  if (!code) return ""

  if (code.startsWith("Key")) {
    return code.slice(3)
  }

  if (code.startsWith("Digit")) {
    return code.slice(5)
  }

  if (/^Numpad\d$/.test(code)) {
    return `${code.slice(-1)}`
  }

  const map: Record<string, string> = {
    Space: "SPACE",
    Enter: "ENTER",
    Tab: "TAB",
    Escape: "ESC",
    Backspace: "BKSP",

    ShiftLeft: "LSHIFT",
    ShiftRight: "RSHIFT",

    ControlLeft: "LCTRL",
    ControlRight: "RCTRL",

    AltLeft: "LALT",
    AltRight: "RALT",

    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  }

  return map[code] ?? code
}

export const useInputEngine = create<InputState>((set, get) => {
  let pressHandler: ((e: KeyboardEvent) => void) | null = null
  let releaseHandler: ((e: KeyboardEvent) => void) | null = null
  let blurHandler: ((e: FocusEvent) => void) | null = null
  let visibilityHandler: ((e: Event) => void) | null = null

  const pressed = new Map<string, KeyEvent["key"]>()

  const handlePress = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null
    if (
      target &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
    ) {
      return
    }

    const bindings = useKeyBindings.getState().bindings
    if (!bindings) return

    const code = e.code
    const keyLower = e.key.toLowerCase()

    const isBound =
      code === bindings.k1 ||
      code === bindings.k2 ||
      keyLower === bindings.k1?.toLowerCase() ||
      keyLower === bindings.k2?.toLowerCase()

    if (!isBound) return

    if (e.repeat) return

    if (pressed.has(code)) return
    const key = code === bindings.k1 || keyLower === bindings.k1?.toLowerCase() ? "k1" : "k2"
    pressed.set(code, key)

    const event: KeyEvent = {
      code,
      timestamp: e.timeStamp,
      key,
    }

    useStreamStats.getState().recordKeyPress(event)

    set({ pressedKeys: new Set(pressed.keys()) })
  }

  const releaseCode = (code: string, timestamp: number) => {
    const key = pressed.get(code)
    if (!key) return
    pressed.delete(code)

    const event: KeyEvent = { code, timestamp, key }
    useStreamStats.getState().recordKeyRelease(event)
  }

  const handleRelease = (e: KeyboardEvent) => {
    if (!pressed.has(e.code)) return

    releaseCode(e.code, e.timeStamp)
    set({ pressedKeys: new Set(pressed.keys()) })
  }

  const releaseAll = (timestamp: number) => {
    for (const code of pressed.keys()) {
      releaseCode(code, timestamp)
    }
    set({ pressedKeys: new Set() })
  }

  const handleBlur = (e: FocusEvent) => {
    releaseAll(e.timeStamp)
  }

  const handleVisibilityChange = (e: Event) => {
    if (document.visibilityState === "hidden") {
      releaseAll(e.timeStamp)
    }
  }

  return {
    pressedKeys: new Set(),
    started: false,

    start: () => {
      if (get().started) return

      pressHandler = handlePress
      releaseHandler = handleRelease

      blurHandler = handleBlur
      visibilityHandler = handleVisibilityChange

      window.addEventListener("keydown", pressHandler, { passive: true })
      window.addEventListener("keyup", releaseHandler, { passive: true })
      window.addEventListener("blur", blurHandler)
      document.addEventListener("visibilitychange", visibilityHandler)

      set({ started: true })
    },

    stop: () => {
      if (!get().started) return

      if (pressHandler) window.removeEventListener("keydown", pressHandler)
      if (releaseHandler) window.removeEventListener("keyup", releaseHandler)
      if (blurHandler) window.removeEventListener("blur", blurHandler)
      if (visibilityHandler) document.removeEventListener("visibilitychange", visibilityHandler)

      pressHandler = null
      releaseHandler = null
      blurHandler = null
      visibilityHandler = null

      pressed.clear()

      set({
        started: false,
        pressedKeys: new Set(),
      })
    },

    reset: () => {
      pressed.clear()

      set({
        pressedKeys: new Set(),
      })
    },
  }
})
